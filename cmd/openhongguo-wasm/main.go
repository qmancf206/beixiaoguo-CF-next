//go:build js && wasm

package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"syscall/js"
	"time"

	"github.com/beilunyang/openhongguo/sdk"
	"github.com/beilunyang/openhongguo/sdk/model"
)

func main() {
	js.Global().Set("__BXG_OPENHONGGUO", js.ValueOf(map[string]any{
		"newClient": js.FuncOf(newClient),
	}))
	if ready := js.Global().Get("__BXG_OPENHONGGUO_READY_CALLBACK"); ready.Type() == js.TypeFunction {
		ready.Invoke()
	}
	select {}
}

type clientConfig struct {
	APIOrigin string `json:"apiOrigin"`
	RegisterOrigin string `json:"registerOrigin"`
	DistributionOrigin string `json:"distributionOrigin"`
	Device model.Device `json:"device"`
}

func newClient(_ js.Value, args []js.Value) any {
	if len(args) < 1 { return map[string]any{"error": "missing client configuration"} }
	config := args[0]
	transport, profile := config.Get("transport"), config.Get("profile")
	if transport.Type() != js.TypeFunction { return map[string]any{"error": "transport callback is required"} }
	for _, name := range []string{"load", "save", "reset"} {
		if profile.Type() != js.TypeObject || profile.Get(name).Type() != js.TypeFunction {
			return map[string]any{"error": "profile." + name + " callback is required"}
		}
	}
	var cfg clientConfig
	if raw := config.Get("options"); raw.Type() == js.TypeString && raw.String() != "" {
		if err := json.Unmarshal([]byte(raw.String()), &cfg); err != nil {
			return map[string]any{"error": "invalid client options"}
		}
	}
	if cfg.Device == (model.Device{}) { cfg.Device = model.DefaultDevice }
	client, err := sdk.NewClient(sdk.Options{
		Transport: jsTransport{fn: transport},
		ProfileStore: jsProfileStore{value: profile},
		Device: cfg.Device,
		DeviceResets: sdk.Int(0),
		RetryAttempts: 2,
		APIOrigin: cfg.APIOrigin,
		RegisterOrigin: cfg.RegisterOrigin,
		DistributionOrigin: cfg.DistributionOrigin,
	})
	if err != nil { return map[string]any{"error": err.Error()} }
	call := js.FuncOf(func(_ js.Value, callArgs []js.Value) any {
		if len(callArgs) < 1 { return rejected(errors.New("call needs a method name")) }
		method := callArgs[0].String()
		rawArgs := "[]"
		if len(callArgs) > 1 && callArgs[1].Type() == js.TypeString { rawArgs = callArgs[1].String() }
		return promise(func() (any, error) {
			ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
			defer cancel()
			return dispatch(ctx, client, method, rawArgs)
		})
	})
	return map[string]any{"call": call}
}

type playbackResult struct {
	Playback *model.Playback `json:"playback"`
	ContentKey *model.ContentKey `json:"contentKey,omitempty"`
	ContentKeyError string `json:"contentKeyError,omitempty"`
}

func dispatch(ctx context.Context, c *sdk.Client, method, raw string) (any, error) {
	var args []json.RawMessage
	if err := json.Unmarshal([]byte(raw), &args); err != nil { return nil, fmt.Errorf("invalid arguments") }
	switch method {
	case "discover":
		var opts sdk.DiscoverOptions
		if err := decodeArg(args, 0, &opts); err != nil { return nil, err }
		return c.Discover(ctx, opts)
	case "search":
		var query string
		var opts sdk.SearchOptions
		if err := decodeArg(args, 0, &query); err != nil { return nil, err }
		if err := decodeArg(args, 1, &opts); err != nil { return nil, err }
		return c.Search(ctx, query, opts)
	case "searchCues":
		return c.SearchCues(ctx)
	case "getSeries":
		var id string
		if err := decodeArg(args, 0, &id); err != nil { return nil, err }
		return c.GetSeries(ctx, id)
	case "listEpisodes":
		var id string
		var opts sdk.EpisodeOptions
		if err := decodeArg(args, 0, &id); err != nil { return nil, err }
		if err := decodeArg(args, 1, &opts); err != nil { return nil, err }
		return c.ListEpisodes(ctx, id, opts)
	case "resolvePlayback":
		var id string
		if err := decodeArg(args, 0, &id); err != nil { return nil, err }
		pb, err := c.ResolvePlayback(ctx, id, sdk.PlaybackOptions{})
		if errors.Is(err, sdk.ErrDRMProtected) && pb != nil {
			key, keyErr := sdk.ContentKey(pb)
			if keyErr != nil { return playbackResult{Playback: pb, ContentKeyError: keyErr.Error()}, nil }
			return playbackResult{Playback: pb, ContentKey: &key}, nil
		}
		if err != nil { return nil, err }
		return playbackResult{Playback: pb}, nil
	case "resetDevice":
		return nil, c.ResetDevice(ctx)
	default:
		return nil, fmt.Errorf("unknown SDK method: %s", method)
	}
}

func decodeArg(args []json.RawMessage, index int, dst any) error {
	if index >= len(args) || string(args[index]) == "null" { return nil }
	if err := json.Unmarshal(args[index], dst); err != nil { return fmt.Errorf("invalid argument %d", index+1) }
	return nil
}

type jsTransport struct { fn js.Value }

func (t jsTransport) Do(ctx context.Context, req *sdk.Request) (*sdk.Response, error) {
	if err := ctx.Err(); err != nil { return nil, err }
	headers := map[string]any{}
	for k, v := range req.Headers { headers[k] = v }
	body := js.Global().Get("Uint8Array").New(len(req.Body))
	if len(req.Body) > 0 { js.CopyBytesToJS(body, req.Body) }
	value, err := awaitPromise(t.fn.Invoke(map[string]any{"method": req.Method, "url": req.URL, "headers": headers, "body": body}))
	if err != nil { return nil, fmt.Errorf("%w: browser Fetch failed", sdk.ErrTransport) }
	if value.Type() != js.TypeObject { return nil, fmt.Errorf("%w: invalid browser response", sdk.ErrTransport) }
	resp := &sdk.Response{StatusCode: value.Get("status").Int(), Headers: stringMap(value.Get("headers")), Cookies: stringMap(value.Get("cookies"))}
	bodyValue := value.Get("body")
	if bodyValue.Type() == js.TypeObject && bodyValue.Get("byteLength").Type() == js.TypeNumber {
		resp.Body = make([]byte, bodyValue.Get("byteLength").Int())
		js.CopyBytesToGo(resp.Body, bodyValue)
	}
	return resp, nil
}

type jsProfileStore struct { value js.Value }

func (s jsProfileStore) call(name string, args ...any) (js.Value, error) {
	fn := s.value.Get(name)
	if fn.Type() != js.TypeFunction { return js.Undefined(), fmt.Errorf("profile callback missing") }
	return awaitPromise(fn.Invoke(args...))
}
func (s jsProfileStore) Load(context.Context) (*sdk.DeviceProfile, error) {
	value, err := s.call("load")
	if err != nil { return nil, err }
	if value.Type() != js.TypeString || value.String() == "" { return nil, sdk.ErrProfileNotFound }
	var p sdk.DeviceProfile
	if err := json.Unmarshal([]byte(value.String()), &p); err != nil { return nil, fmt.Errorf("saved anonymous profile is invalid") }
	return &p, nil
}
func (s jsProfileStore) Save(_ context.Context, p *sdk.DeviceProfile) error {
	raw, err := json.Marshal(p)
	if err != nil { return err }
	_, err = s.call("save", string(raw))
	return err
}
func (s jsProfileStore) Reset(context.Context) error { _, err := s.call("reset"); return err }

func stringMap(value js.Value) map[string]string {
	out := map[string]string{}
	if value.Type() != js.TypeObject { return out }
	keys := js.Global().Get("Object").Call("keys", value)
	for i := 0; i < keys.Length(); i++ { key := keys.Index(i).String(); out[key] = value.Get(key).String() }
	return out
}

func awaitPromise(value js.Value) (js.Value, error) {
	if value.Type() != js.TypeObject || value.Get("then").Type() != js.TypeFunction { return value, nil }
	type result struct { value js.Value; err error }
	done := make(chan result, 1)
	onOK := js.FuncOf(func(_ js.Value, args []js.Value) any {
		v := js.Undefined(); if len(args) > 0 { v = args[0] }; done <- result{value: v}; return nil
	})
	onErr := js.FuncOf(func(_ js.Value, args []js.Value) any {
		err := errors.New("browser callback rejected")
		if len(args) > 0 && args[0].Type() == js.TypeObject && args[0].Get("message").Type() == js.TypeString {
			err = errors.New(args[0].Get("message").String())
		}
		done <- result{err: err}; return nil
	})
	value.Call("then", onOK, onErr)
	out := <-done
	onOK.Release(); onErr.Release()
	return out.value, out.err
}

func promise(fn func() (any, error)) js.Value {
	var executor js.Func
	executor = js.FuncOf(func(_ js.Value, args []js.Value) any {
		resolve, reject := args[0], args[1]
		go func() {
			defer executor.Release()
			result, err := fn()
			if err != nil { reject.Invoke(js.Global().Get("Error").New(err.Error())); return }
			encoded, err := json.Marshal(result)
			if err != nil { reject.Invoke(js.Global().Get("Error").New("failed to encode SDK response")); return }
			resolve.Invoke(string(encoded))
		}()
		return nil
	})
	return js.Global().Get("Promise").New(executor)
}
func rejected(err error) js.Value { return js.Global().Get("Promise").Call("reject", js.Global().Get("Error").New(err.Error())) }
