"""Encryption at rest for the most personal files we hold: profile photos and introduction videos.

AES-256-GCM (authenticated: a changed or corrupted file is refused, not decrypted into garbage).
Each file gets its own random 96-bit nonce. Stored as:  b"MME1" | nonce (12 bytes) | ciphertext+tag.

Key: DATA_ENCRYPTION_KEY (base64, 32 bytes). In development, when it's empty, a key is derived from
JWT_SECRET with HKDF so the app works out of the box; app.main refuses to start in production without
a real key. Files saved before encryption was added (no "MME1" prefix) are still read as they are.
"""

from __future__ import annotations

import base64
import os

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from .config import get_settings

MAGIC = b"MME1"


def _key() -> bytes:
    s = get_settings()
    if s.data_encryption_key:
        key = base64.urlsafe_b64decode(s.data_encryption_key + "=" * (-len(s.data_encryption_key) % 4))
        if len(key) != 32:
            raise ValueError("DATA_ENCRYPTION_KEY must be 32 bytes, base64-encoded.")
        return key
    return HKDF(algorithm=hashes.SHA256(), length=32, salt=b"matchmade-media",
                info=b"data-encryption-key").derive(s.jwt_secret.encode())


def encrypt(data: bytes) -> bytes:
    nonce = os.urandom(12)
    return MAGIC + nonce + AESGCM(_key()).encrypt(nonce, data, MAGIC)


def decrypt(blob: bytes) -> bytes:
    blob = bytes(blob)
    if not blob.startswith(MAGIC):
        return blob  # saved before encryption was switched on
    return AESGCM(_key()).decrypt(blob[4:16], blob[16:], MAGIC)
