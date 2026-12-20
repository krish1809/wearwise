"""Fill a test account with 300 numbered items through the API, for many_items.yaml.

For the end-to-end runs only, against the API on the CI runner: python3 many_items.py
http://localhost:8000. Standard library only, so it runs before anything is installed.
"""

import json
import sys
import urllib.request

API = sys.argv[1].rstrip("/") + "/api/v1"
COUNT = 300


def call(method: str, path: str, body: object, token: str | None = None) -> object:
    # The API wants this on every change, as the app sends it.
    headers = {"Content-Type": "application/json", "X-Requested-With": "fetch"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(
        API + path, data=json.dumps(body).encode(), headers=headers, method=method
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        text = response.read()
    return json.loads(text) if text else None


signed_in = call(
    "POST",
    "/auth/app/register",
    {
        "email": "many@example.com",
        "password": "e2e passphrase long",
        "name": "Mo Test",
        "device": {"platform": "android", "model": "CI", "app_version": "0.1.0"},
    },
)
assert isinstance(signed_in, dict)
token = signed_in["access_token"]
call("POST", "/onboarding/finish", {"skipped": False}, token)
# Oldest first, so "Test item 1" is the last tile when the newest come first.
for number in range(1, COUNT + 1):
    call(
        "POST",
        "/items",
        {"category_id": "tshirt", "color_primary": "black", "name": f"Test item {number}"},
        token,
    )
print(f"{COUNT} items for many@example.com")
