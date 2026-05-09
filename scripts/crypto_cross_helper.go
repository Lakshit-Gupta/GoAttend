//go:build ignore

// crypto_cross_helper.go is a tiny CLI used by `test-cross-lang-crypto.ts`
// to round-trip envelope-encrypted ciphertexts between Go and TypeScript.
//
// Usage (via `go run`):
//
//	go run crypto_cross_helper.go encrypt <masterKeyB64> <plaintext>
//	    -> stdout JSON: {"encryptedDEK": "...", "encryptedToken": "..."}
//
//	go run crypto_cross_helper.go encrypt-versioned <masterKeyB64> <plaintext>
//	    -> stdout JSON: {"encryptedDEK": "...", "encryptedToken": "..."}
//	       (encryptedDEK carries the v1 0x01 version prefix)
//
//	go run crypto_cross_helper.go decrypt <masterKeyB64> <encryptedDEK> <encryptedToken>
//	    -> stdout JSON: {"plaintext": "..."}
//	       (decoder accepts BOTH legacy and v1 formats unconditionally)
//
// The script imports the project's crypto package via a temporary go.mod
// with a `replace` directive — see test-cross-lang-crypto.ts for the wiring.
package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"

	cryptopkg "attendance-automation-backend/internal/crypto"
)

func main() {
	if len(os.Args) < 2 {
		fail("usage: crypto_cross_helper.go {encrypt|encrypt-versioned|decrypt} ...")
	}

	switch os.Args[1] {
	case "encrypt", "encrypt-versioned":
		// args: <masterKeyB64> <plaintext>
		if len(os.Args) != 4 {
			fail(fmt.Sprintf("usage: %s <masterKeyB64> <plaintext>", os.Args[1]))
		}
		masterKey, err := base64.StdEncoding.DecodeString(os.Args[2])
		if err != nil || len(masterKey) != cryptopkg.KeySize {
			fail(fmt.Sprintf("invalid master key: %v", err))
		}
		versioned := os.Args[1] == "encrypt-versioned"
		encDEK, encToken, err := cryptopkg.EncryptForUserVersioned(masterKey, os.Args[3], versioned)
		if err != nil {
			fail(fmt.Sprintf("EncryptForUserVersioned: %v", err))
		}
		_ = json.NewEncoder(os.Stdout).Encode(map[string]string{
			"encryptedDEK":   encDEK,
			"encryptedToken": encToken,
		})
	case "decrypt":
		// args: <masterKeyB64> <encryptedDEK> <encryptedToken>
		if len(os.Args) != 5 {
			fail("usage: decrypt <masterKeyB64> <encryptedDEK> <encryptedToken>")
		}
		masterKey, err := base64.StdEncoding.DecodeString(os.Args[2])
		if err != nil || len(masterKey) != cryptopkg.KeySize {
			fail(fmt.Sprintf("invalid master key: %v", err))
		}
		plain, err := cryptopkg.DecryptForUser(masterKey, os.Args[3], os.Args[4])
		if err != nil {
			fail(fmt.Sprintf("DecryptForUser: %v", err))
		}
		_ = json.NewEncoder(os.Stdout).Encode(map[string]string{
			"plaintext": plain,
		})
	default:
		fail(fmt.Sprintf("unknown command %q", os.Args[1]))
	}
}

func fail(msg string) {
	fmt.Fprintln(os.Stderr, "ERROR:", msg)
	os.Exit(1)
}
