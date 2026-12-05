import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1080, "height": 1920})
        await pg.goto("file:///tmp/guide_shots/guide.html"); await pg.wait_for_timeout(1500)
        await pg.evaluate("document.fonts.ready")
        n = await pg.evaluate("document.querySelectorAll('.pg').length")
        if "png" in sys.argv:
            for i in range(n):
                el = pg.locator(".pg").nth(i)
                await el.screenshot(path=f"/tmp/guide_shots/p{i+1:02d}.png", scale="css")
        await pg.pdf(path="/tmp/guide_shots/member-guide.pdf", width="1080px", height="1920px", print_background=True, prefer_css_page_size=True)
        await b.close()
asyncio.run(main())
