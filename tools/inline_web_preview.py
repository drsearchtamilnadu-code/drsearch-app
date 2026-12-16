import sys, re, base64, io, os
from PIL import Image
web, out = sys.argv[1], sys.argv[2]
html = open(os.path.join(web, "index.html")).read()
def data_uri(rel):
    path = os.path.join(web, rel.lstrip("/"))
    if not os.path.exists(path):
        alt = re.sub(r"\.png$", "@1x.png", path)
        path = alt if os.path.exists(alt) else path
    im = Image.open(path)
    if max(im.size) > 384: im.thumbnail((384, 384))
    b = io.BytesIO(); im.save(b, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
def font_uri(rel):
    return "data:font/ttf;base64," + base64.b64encode(open(os.path.join(web, rel.lstrip("/")), "rb").read()).decode()
def inline_js(m):
    js = open(os.path.join(web, m.group(1).lstrip("/"))).read()
    js = re.sub(r'"(/assets/[^"]+\.png)"', lambda a: '"' + data_uri(a.group(1)) + '"', js)
    js = re.sub(r'"(/assets/[^"]+\.ttf)"', lambda a: '"' + font_uri(a.group(1)) + '"', js)
    return "<script>" + js.replace("</script", "<\\/script") + "</script>"
boot = ("<script>try{if(location.pathname!=='/')history.replaceState(null,'','/')}catch(e){}</script>")
html = re.sub(r'<script src="([^"]+)" defer></script>', inline_js, html)
html = html.replace('<link rel="icon" href="/favicon.ico"/>', '')
html = html.replace("<title>DR.SEARCH</title>", "<title>DR.SEARCH app preview</title>\n<meta name=\"claude:search\" content=\"Clickable preview of the DR.SEARCH Business Profile Manager Android app with sample data. Sign in as a demo client, employee or admin to try connecting Google, choosing locations, viewing reviews and approving AI review replies. Blue and orange mobile app layout with bottom tabs.\">" + boot)
html = html.replace('<meta httpEquiv="X-UA-Compatible" content="IE=edge" />', '')
# scripts were deferred; inline scripts run immediately, so move them after #root (they already are in body)
open(out, "w").write(html)
print(len(html))
