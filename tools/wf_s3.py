#!/usr/bin/env python3
"""POST files to Webflow's S3 after create_asset. stdin lines: <local path> <asset id> <X-Amz-Date> <signature> <content-type>
The policy is rebuilt from the same template Webflow signs (checked byte-exact against a returned policy)."""
import sys, json, base64, datetime, subprocess, os
SITE = '6af4aa809d5f6ede210ed0fb'; CRED = 'AKIAQLLHWD6MEJGETLST/%s/us-east-1/s3/aws4_request'
for line in sys.stdin:
    if not line.strip(): continue
    path, aid, date, sig, ct = line.split()
    key = '%s/%s_%s' % (SITE, aid, os.path.basename(path))
    t = datetime.datetime.strptime(date, '%Y%m%dT%H%M%SZ') + datetime.timedelta(hours=1)
    cred = CRED % date[:8]
    pol = {"expiration": t.strftime('%Y-%m-%dT%H:%M:%SZ'), "conditions": [["starts-with", "$key", SITE + "/"], {"cache-control": "max-age=31536000"}, {"Content-Type": ct}, {"success_action_status": "201"}, ["starts-with", "$Content-Type", ct], ["content-length-range", 0, 31457280], {"acl": "public-read"}, {"bucket": "webflow-prod-assets"}, {"X-Amz-Algorithm": "AWS4-HMAC-SHA256"}, {"X-Amz-Credential": cred}, {"X-Amz-Date": date}, {"key": key}]}
    p = base64.b64encode(json.dumps(pol, separators=(',', ':'), ensure_ascii=False).encode()).decode()
    args = ['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}', 'https://webflow-prod-assets.s3.amazonaws.com/']
    for k, v in [('acl', 'public-read'), ('bucket', 'webflow-prod-assets'), ('X-Amz-Algorithm', 'AWS4-HMAC-SHA256'), ('X-Amz-Credential', cred), ('X-Amz-Date', date), ('key', key), ('Policy', p), ('X-Amz-Signature', sig), ('success_action_status', '201'), ('Content-Type', ct), ('Cache-Control', 'max-age=31536000')]:
        args += ['--form-string', '%s=%s' % (k, v)]
    args += ['-F', 'file=@%s;type=%s' % (path, ct)]
    code = subprocess.run(args, capture_output=True, text=True).stdout
    print(os.path.basename(path), aid, code, 'https://cdn.prod.website-files.com/%s/%s_%s' % (SITE, aid, os.path.basename(path)))
