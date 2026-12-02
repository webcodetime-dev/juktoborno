#!/usr/bin/env python3
"""Build the Cloudflare Workers static-assets manifest for web/dist.

The website is deployed as an assets-only Worker named `juktoborno`
(custom domains juktoborno.org and www.juktoborno.org, SPA fallback on).
Deploy steps: run `npm run build` in web/, run this script, create an
assets upload session with the manifest, upload the listed files, then
PUT the Worker with the completion token in metadata.assets.jwt.
"""
import base64, hashlib, json, os, sys

root = sys.argv[1] if len(sys.argv) > 1 else "web/dist"
manifest = {}
for dirpath, _, files in os.walk(root):
    for f in files:
        full = os.path.join(dirpath, f)
        rel = "/" + os.path.relpath(full, root).replace(os.sep, "/")
        if rel == "/_redirects":
            continue
        data = open(full, "rb").read()
        ext = os.path.splitext(rel)[1][1:]
        h = hashlib.sha256((base64.b64encode(data).decode() + ext).encode()).hexdigest()[:32]
        manifest[rel] = {"hash": h, "size": len(data)}
print(json.dumps(manifest))
