"""Make the self-signed certificate for scripts/dev-https.mjs (once; kept in .data/https).

Run with the API's environment, which has `cryptography`:
    uv run --directory services/api python ../../scripts/dev-cert.py
It covers localhost and every IPv4 address of this machine, so the browser's warning is
only about who signed it, not about the address.
"""

import datetime
import ipaddress
import socket
import sys
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID

out = Path(__file__).resolve().parent.parent / ".data" / "https"
out.mkdir(parents=True, exist_ok=True)

addresses = {"127.0.0.1"}
try:
    addresses |= {a[4][0] for a in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)}
except OSError:
    pass
addresses |= set(sys.argv[1:])  # extra addresses, e.g. one the script did not see

key = ec.generate_private_key(ec.SECP256R1())
name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Sannidhi (local)")])
now = datetime.datetime.now(datetime.UTC)
names = [x509.DNSName("localhost")] + [x509.IPAddress(ipaddress.ip_address(a))
                                       for a in sorted(addresses)]
cert = (
    x509.CertificateBuilder()
    .subject_name(name)
    .issuer_name(name)
    .public_key(key.public_key())
    .serial_number(x509.random_serial_number())
    .not_valid_before(now - datetime.timedelta(days=1))
    .not_valid_after(now + datetime.timedelta(days=365))
    .add_extension(x509.SubjectAlternativeName(names), critical=False)
    .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
    .sign(key, hashes.SHA256())
)
(out / "key.pem").write_bytes(key.private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
    serialization.NoEncryption()))
(out / "cert.pem").write_bytes(cert.public_bytes(serialization.Encoding.PEM))
print(f"certificate for localhost, {', '.join(sorted(addresses))} -> {out}")
