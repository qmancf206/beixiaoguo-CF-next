package cenc

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"testing"
)

type infoKind int

const (
	infoSENC infoKind = iota
	infoSENCSubsamples
	infoSAIO
)

type fixture struct {
	key   []byte
	file  []byte
	clear []byte
}

func makeFixture(kind infoKind, moovLast bool, sampleCount int) fixture {
	return makeFixtureWithIV(kind, moovLast, sampleCount, 8)
}

func makeFixtureWithIV(kind infoKind, moovLast bool, sampleCount, ivSize int) fixture {
	rng := rand.New(rand.NewSource(42))
	key := make([]byte, 16)
	for i := range key { key[i] = byte(i*7+3) }
	sizes := make([]int, sampleCount)
	plain := make([][]byte, sampleCount)
	ivs := make([][]byte, sampleCount)
	subs := make([][]subsample, sampleCount)
	for i := 0; i < sampleCount; i++ {
		sizes[i] = 3000 + rng.Intn(9000)
		plain[i] = make([]byte, sizes[i])
		_, _ = rng.Read(plain[i])
		ivs[i] = make([]byte, ivSize)
		_, _ = rng.Read(ivs[i])
		if kind == infoSENCSubsamples {
			subs[i] = []subsample{{clear: 100, encrypted: 1000}, {clear: 37, encrypted: int64(sizes[i]-100-1000-37-50)}, {clear: 50, encrypted: 0}}
		}
	}
	// A non-nil, zero-entry subsample table means this sample is entirely clear.
	if kind == infoSENCSubsamples && sampleCount > 0 {
		subs[0] = []subsample{}
	}
	encrypted := make([][]byte, sampleCount)
	for i := range plain {
		encrypted[i] = encryptSample(plain[i], ivs[i], subs[i], key, kind == infoSENCSubsamples)
	}

	var encryptedFile, clearFile []byte
	var payloadAt int64
	for pass := 0; pass < 2; pass++ {
		var aux [][]byte
		if kind == infoSAIO { aux = ivs }
		auxBytes := concat(aux)
		auxAt := payloadAt
		samplesAt := payloadAt + int64(len(auxBytes))
		build := func(makeClear bool) []byte {
			ftyp := makeBox("ftyp", append(append(ascii("isom"), u32(0)...), append(ascii("isom"), ascii("iso2")...)...))
			moov := makeMoov(makeClear, kind, sizes, ivs, subs, samplesAt, auxAt)
			payload := auxBytes
			if makeClear { payload = append(append([]byte(nil), auxBytes...), concat(plain)...)} else { payload = append(append([]byte(nil), auxBytes...), concat(encrypted)...)}
			mdat := makeBox("mdat", payload)
			if moovLast { return concat([][]byte{ftyp, mdat, moov}) }
			return concat([][]byte{ftyp, moov, mdat})
		}
		encryptedFile = build(false)
		clearFile = build(true)
		if pass == 0 {
			ftypSize := int64(8 + 4 + 4 + 8)
			mdatPayload := int64(len(auxBytes) + len(concat(encrypted)))
			moovSize := int64(len(encryptedFile)) - ftypSize - 8 - mdatPayload
			if moovLast { payloadAt = ftypSize + 8 } else { payloadAt = ftypSize + moovSize + 8 }
		}
	}
	return fixture{key:key,file:encryptedFile,clear:clearFile}
}

func encryptSample(plain, rawIV []byte, subs []subsample, key []byte, hasSubsampleTable bool) []byte {
	out := append([]byte(nil), plain...)
	var ranges [][2]int
	if !hasSubsampleTable {
		ranges = append(ranges, [2]int{0,len(plain)})
	} else {
		pos := 0
		for _, sub := range subs {
			pos += int(sub.clear)
			if sub.encrypted > 0 {
				ranges = append(ranges,[2]int{pos,int(sub.encrypted)})
			}
			pos += int(sub.encrypted)
		}
	}
	var streamPlain []byte
	for _, r := range ranges {
		streamPlain = append(streamPlain, plain[r[0]:r[0]+r[1]]...)
	}
	var iv16 [16]byte
	copy(iv16[:], rawIV)
	block, _ := aes.NewCipher(key)
	ctr := cipher.NewCTR(block, iv16[:])
	streamCipher := make([]byte,len(streamPlain))
	ctr.XORKeyStream(streamCipher,streamPlain)
	at:=0
	for _,r:=range ranges {
		copy(out[r[0]:r[0]+r[1]],streamCipher[at:at+r[1]])
		at+=r[1]
	}
	return out
}

func makeMoov(clear bool, kind infoKind, sizes []int, ivs [][]byte, subs [][]subsample, chunkAt, auxAt int64) []byte {
	n := len(sizes)
	ivSize := 8
	if len(ivs) > 0 { ivSize = len(ivs[0]) }
	tenc := fullBox("tenc", append([]byte{0,0,1,byte(ivSize)}, bytesRepeat(0xab,16)...))
	sinf := makeBox("sinf", concat([][]byte{
		makeBox("frma",ascii("hvc1")),
		fullBox("schm",append(ascii("cenc"),u32(0x10000)...)),
		makeBox("schi",tenc),
	}))
	if clear {
		sinf = replaceType(sinf,"free")
	}
	entryType := "encv"
	if clear { entryType = "hvc1" }
	entry := makeBox(entryType,append(bytesRepeat(0,78),append(makeBox("hvcC",[]byte{1,2,3,4}),sinf...)...))
	stsd := fullBox("stsd",append(u32(1),entry...))
	stszBody := append(u32(0),u32(int64(n))...)
	for _,size := range sizes { stszBody=append(stszBody,u32(int64(size))...) }
	stsz := fullBox("stsz",stszBody)
	cttsBody := append(u32(1), u32(int64(n))...)
	cttsBody = append(cttsBody, u32(-2)...)
	ctts := fullBox("ctts", cttsBody)
	ctts[8] = 1 // version 1 stores signed composition offsets
	first:=min(5,n)
	chunkCount:=1
	if n>first { chunkCount=2 }
	stscBody:=append(u32(int64(chunkCount)),u32(1)...)
	stscBody=append(stscBody,u32(int64(first))...)
	stscBody=append(stscBody,u32(1)...)
	if chunkCount==2 {
		stscBody=append(stscBody,u32(2)...)
		stscBody=append(stscBody,u32(int64(n-first))...)
		stscBody=append(stscBody,u32(1)...)
	}
	stsc:=fullBox("stsc",stscBody)
	stcoBody:=append(u32(int64(chunkCount)),u32(chunkAt)...)
	if chunkCount==2 {
		second:=chunkAt
		for _,s:=range sizes[:first] { second+=int64(s) }
		stcoBody=append(stcoBody,u32(second)...)
	}
	stco:=fullBox("stco",stcoBody)

	var protection []byte
	switch kind {
	case infoSENC,infoSENCSubsamples:
		body:=append([]byte(nil),u32(int64(n))...)
		for i:=0;i<n;i++ {
			body=append(body,ivs[i]...)
			if kind==infoSENCSubsamples {
				body=append(body,u16(len(subs[i]))...)
				for _,sub:=range subs[i] {
					body=append(body,u16(int(sub.clear))...)
					body=append(body,u32(sub.encrypted)...)
				}
			}
		}
		name:="senc"
		if clear { name="free" }
		flags:=0
		if kind==infoSENCSubsamples { flags=2 }
		protection=fullBoxFlags(name,flags,body)
	case infoSAIO:
		saiz:=fullBox("saiz",append([]byte{byte(ivSize)},u32(int64(n))...))
		saio:=fullBox("saio",append(u32(1),u32(auxAt)...))
		if clear { saiz=replaceType(saiz,"free"); saio=replaceType(saio,"free") }
		protection=append(saiz,saio...)
	}
	stbl:=makeBox("stbl",concat([][]byte{stsd,stsz,ctts,stsc,makeBox("stco",stco[8:]),protection}))
	trak:=makeBox("trak",makeBox("mdia",makeBox("minf",stbl)))
	pssh:=fullBox("pssh",bytesRepeat(0x11,20))
	if clear { pssh=replaceType(pssh,"free") }
	return makeBox("moov",append(trak,pssh...))
}

func makeBox(name string, body []byte) []byte {
	return append(append(u32(int64(8+len(body))),ascii(name)...),body...)
}
func fullBox(name string,body []byte) []byte { return fullBoxFlags(name,0,body) }
func fullBoxFlags(name string,flags int,body []byte) []byte {
	return makeBox(name,append([]byte{0,byte(flags>>16),byte(flags>>8),byte(flags)},body...))
}
func replaceType(b []byte,name string) []byte { out:=append([]byte(nil),b...); copy(out[4:8],name); return out }
func ascii(s string) []byte { return []byte(s) }
func u16(v int) []byte { return []byte{byte(v>>8),byte(v)} }
func u32(v int64) []byte { return []byte{byte(v>>24),byte(v>>16),byte(v>>8),byte(v)} }
func bytesRepeat(v byte,n int) []byte { b:=make([]byte,n); for i:=range b {b[i]=v}; return b }
func concat(parts [][]byte) []byte { var out []byte; for _,p:=range parts {out=append(out,p...)}; return out }

func TestExportWASMFixtures(t *testing.T) {
	dir := os.Getenv("CENC_WASM_FIXTURE_DIR")
	if dir == "" {
		t.Skip("set CENC_WASM_FIXTURE_DIR to export temporary browser-WASM equivalence fixtures")
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		name string
		kind infoKind
		moovLast bool
		ivSize int
	}{
		{name: "senc-iv8", kind: infoSENC, ivSize: 8},
		{name: "subsamples-iv8", kind: infoSENCSubsamples, ivSize: 8},
		{name: "saio-tail-moov-iv8", kind: infoSAIO, moovLast: true, ivSize: 8},
		{name: "senc-iv16", kind: infoSENC, ivSize: 16},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			f := makeFixtureWithIV(tc.kind, tc.moovLast, 12, tc.ivSize)
			layout, err := Open(int64(len(f.file)), f.key, func(offset, count int64) ([]byte, error) {
				if offset < 0 || count < 0 || offset+count > int64(len(f.file)) {
					return nil, fmt.Errorf("fixture range out of bounds: %d + %d", offset, count)
				}
				return append([]byte(nil), f.file[offset:offset+count]...), nil
			})
			if err != nil {
				t.Fatal(err)
			}
			native := append([]byte(nil), f.file...)
			layout.Decrypt(native, 0)
			if !bytes.Equal(native, f.clear) {
				t.Fatal("native Go CENC output differs from expected clear fixture")
			}
			files := map[string][]byte{
				tc.name + ".encrypted.mp4": f.file,
				tc.name + ".native.mp4": native,
				tc.name + ".key.hex": []byte(hex.EncodeToString(f.key)),
			}
			for name, data := range files {
				if err := os.WriteFile(filepath.Join(dir, name), data, 0o600); err != nil {
					t.Fatal(err)
				}
			}
		})
	}
}

func TestDecryptWholeFile(t *testing.T) {
	for _,kind:=range []infoKind{infoSENC,infoSENCSubsamples,infoSAIO} {
		t.Run(fmt.Sprint(kind),func(t *testing.T){
			f:=makeFixture(kind,false,12)
			layout,err:=Open(int64(len(f.file)),f.key,func(off,n int64)([]byte,error){
				return append([]byte(nil),f.file[off:off+n]...),nil
			})
			if err!=nil {t.Fatal(err)}
			if !layout.IsProtected(){t.Fatal("expected protected layout")}
			got:=append([]byte(nil),f.file...)
			layout.Decrypt(got,0)
			if !bytes.Equal(got,f.clear){t.Fatal("decrypted file differs from clear fixture")}
		})
	}
}

func TestDecryptArbitraryRanges(t *testing.T) {
	for _,kind:=range []infoKind{infoSENC,infoSENCSubsamples,infoSAIO} {
		t.Run(fmt.Sprint(kind),func(t *testing.T){
			f:=makeFixture(kind,false,12)
			layout,err:=Open(int64(len(f.file)),f.key,func(off,n int64)([]byte,error){
				return append([]byte(nil),f.file[off:off+n]...),nil
			})
			if err!=nil {t.Fatal(err)}
			rng:=rand.New(rand.NewSource(7))
			for round:=0;round<10;round++ {
				got:=append([]byte(nil),f.file...)
				for off:=0;off<len(got); {
					n:=1+rng.Intn(9000)
					if off+n>len(got){n=len(got)-off}
					layout.Decrypt(got[off:off+n],int64(off))
					off+=n
				}
				if !bytes.Equal(got,f.clear){t.Fatalf("round %d differs from whole clear file",round)}
			}
		})
	}
}

func TestFindMoovAfterLargeMdat(t *testing.T) {
	f:=makeFixture(infoSENC,true,12)
	if len(f.file)<=64<<10 {t.Fatalf("fixture too small: %d",len(f.file))}
	layout,err:=Open(int64(len(f.file)),f.key,func(off,n int64)([]byte,error){
		return append([]byte(nil),f.file[off:off+n]...),nil
	})
	if err!=nil {t.Fatal(err)}
	got:=append([]byte(nil),f.file...)
	layout.Decrypt(got,0)
	if !bytes.Equal(got,f.clear){t.Fatal("moov-at-end decrypt mismatch")}
}

func TestOpenRejectsInvalidKey(t *testing.T) {
	f:=makeFixture(infoSENC,false,3)
	_,err:=Open(int64(len(f.file)),[]byte{1,2,3},func(off,n int64)([]byte,error){
		return append([]byte(nil),f.file[off:off+n]...),nil
	})
	if err==nil {t.Fatal("expected invalid-key error")}
}

func TestDecryptConcurrentRanges(t *testing.T) {
	f:=makeFixture(infoSENCSubsamples,false,12)
	layout,err:=Open(int64(len(f.file)),f.key,func(off,n int64)([]byte,error){
		return append([]byte(nil),f.file[off:off+n]...),nil
	})
	if err!=nil {t.Fatal(err)}
	got:=append([]byte(nil),f.file...)
	// Each goroutine owns an independent byte range buffer.
	type result struct { off int; data []byte }
	ranges:=make([]result,0)
	for off:=0;off<len(got); {
		n:=min(4096,len(got)-off)
		ranges=append(ranges,result{off:off,data:append([]byte(nil),got[off:off+n]...)})
		off+=n
	}
	done:=make(chan result,len(ranges))
	for _,r:=range ranges {
		go func(r result){layout.Decrypt(r.data,int64(r.off));done<-r}(r)
	}
	for range ranges {
		r:=<-done
		copy(got[r.off:r.off+len(r.data)],r.data)
	}
	if !bytes.Equal(got,f.clear){t.Fatal("concurrent range decrypt mismatch")}
}

func TestDecodeUtilities(t *testing.T) {
	got:=be32([]byte{0,0,1,2},0)
	if got!=258 {t.Fatalf("be32 = %d",got)}
	if be16([]byte{0x12,0x34},0)!=0x1234 {t.Fatal("be16 mismatch")}
	var v [8]byte
	binary.BigEndian.PutUint64(v[:],0x0102030405060708)
	if binary.BigEndian.Uint64(v[:])!=0x0102030405060708 {t.Fatal("binary helper mismatch")}
}


func TestRejectsMalformedSaizAndSubsampleBounds(t *testing.T) {
	saioFix := makeFixture(infoSAIO, false, 4)
	malformedSaiz := append([]byte(nil), saioFix.file...)
	idx := bytes.Index(malformedSaiz, []byte("saiz"))
	if idx < 4 || idx+13 > len(malformedSaiz) { t.Fatal("saiz box not found or truncated") }
	// saiz: type offset + 5 is the 32-bit sample_count.
	copy(malformedSaiz[idx+9:idx+13], []byte{0x00, 0x0f, 0x42, 0x41}) // 1,000,001
	if _, err := Open(int64(len(malformedSaiz)), saioFix.key, func(off, n int64) ([]byte, error) {
		return append([]byte(nil), malformedSaiz[off:off+n]...), nil
	}); err == nil {
		t.Fatal("expected oversized saiz sample count to be rejected")
	}

	subFix := makeFixture(infoSENCSubsamples, false, 4)
	malformedSub := append([]byte(nil), subFix.file...)
	sencIdx := bytes.Index(malformedSub, []byte("senc"))
	if sencIdx < 0 || sencIdx+38 > len(malformedSub) { t.Fatal("senc box not found or truncated") }
	// Sample 0 deliberately has zero subsample entries. Sample 1 starts at
	// type offset + 22; its first entry starts at +32 (IV + count included).
	// Make encrypted_bytes exceed the owning sample size, which must be rejected.
	entryPos := sencIdx + 32
	malformedSub[entryPos], malformedSub[entryPos+1] = 0, 0
	copy(malformedSub[entryPos+2:entryPos+6], []byte{0xff, 0xff, 0xff, 0xff})
	if got := binary.BigEndian.Uint32(malformedSub[entryPos+2:entryPos+6]); got != ^uint32(0) {
		t.Fatalf("test fixture encrypted-byte length = %d, want max uint32", got)
	}
	if _, err := Open(int64(len(malformedSub)), subFix.key, func(off, n int64) ([]byte, error) {
		return append([]byte(nil), malformedSub[off:off+n]...), nil
	}); err == nil {
		t.Fatal("expected oversized subsample lengths to be rejected")
	}
}
