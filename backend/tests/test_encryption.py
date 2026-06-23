"""
Tests for supabase_store.py's encryption helpers.

Only the encrypt/decrypt functions are pure logic — everything else in
that module talks to Supabase, so it needs either a live test project or
heavier mocking to test meaningfully. This is deliberately scoped to
what's safely testable without either of those.
"""
import sys
import os

# Supabase client construction needs these env vars to be set, but
# doesn't make a network call just by importing — safe to use dummy
# values for testing the encryption functions, which don't touch the
# network at all.
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "dummy-key-for-tests")

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import supabase_store  # noqa: E402


class TestEncryption:
    def test_roundtrip(self):
        secret = "test-secret-key"
        original = "my-super-secret-imap-password"
        encrypted = supabase_store.encrypt(secret, original)
        assert encrypted != original
        assert supabase_store.decrypt(secret, encrypted) == original

    def test_same_plaintext_produces_different_ciphertext(self):
        # Each call uses a fresh random IV — encrypting the same string
        # twice should never produce identical output. This is what
        # makes it real encryption rather than the old XOR scheme
        # (CHANGELOG item 7) — reusing an IV would leak structure.
        secret = "test-secret-key"
        a = supabase_store.encrypt(secret, "same input")
        b = supabase_store.encrypt(secret, "same input")
        assert a != b
        assert supabase_store.decrypt(secret, a) == "same input"
        assert supabase_store.decrypt(secret, b) == "same input"

    def test_none_passthrough(self):
        # None is a valid "no token stored yet" state and must not crash
        assert supabase_store.encrypt("any-key", None) is None
        assert supabase_store.decrypt("any-key", None) is None

    def test_wrong_key_does_not_silently_succeed(self):
        encrypted = supabase_store.encrypt("correct-key", "sensitive data")
        try:
            result = supabase_store.decrypt("wrong-key", encrypted)
            # If it didn't raise, it must NOT have returned the original
            # plaintext by coincidence.
            assert result != "sensitive data"
        except (ValueError, UnicodeDecodeError):
            pass  # expected — wrong key should fail to unpad/decode cleanly

    def test_handles_unicode(self):
        secret = "test-secret-key"
        original = "Akaun anda telah disekat — sila sahkan sekarang"
        encrypted = supabase_store.encrypt(secret, original)
        assert supabase_store.decrypt(secret, encrypted) == original
