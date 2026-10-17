"""Capture the game's key screens into docs/screenshots (for the GitHub repo)."""
import pathlib
from playwright.sync_api import sync_playwright

EXE = r"C:\Users\Lenovo\AppData\Local\ms-playwright\chromium-1091\chrome-win\chrome.exe"
OUT = pathlib.Path(r"D:\Projects\其他项目\创作空间\the-little-heretic\docs\screenshots")
OUT.mkdir(parents=True, exist_ok=True)
URL = "http://127.0.0.1:8782/"


def shot(pg, name):
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(OUT / f"{name}.png"))
    print("  ->", name)


def next_page(pg):
    pg.evaluate("window.__heretic.player.x = 99999")
    pg.wait_for_timeout(1200)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=EXE, headless=True)
    pg = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)

    pg.goto(URL, wait_until="load")
    pg.evaluate("localStorage.clear()")
    pg.reload(wait_until="load")
    pg.wait_for_timeout(1800)
    shot(pg, "01-title")

    pg.evaluate("document.getElementById('startNew').click()")
    pg.wait_for_timeout(1000)
    pg.evaluate("window.__heretic.player.x = 620")
    shot(pg, "02-street")

    next_page(pg)
    shot(pg, "03-church")
    next_page(pg)
    shot(pg, "04-graveyard")
    next_page(pg)
    shot(pg, "05-forest")

    for _ in range(3):
        pg.evaluate("window.__heretic.player.x = -999")
        pg.wait_for_timeout(1100)
    pg.evaluate("window.__heretic.S.phase = 'night'; window.__heretic.player.x = 900")
    shot(pg, "06-night")

    pg.evaluate("""(() => {
        const H = window.__heretic;
        H.S.phase = 'day';
        H.S.inv = { moonpetal: 3, toadeye: 2, honey: 2, nail: 1, tear: 1 };
        H.api.openCraft();
    })()""")
    shot(pg, "07-craft")

    pg.evaluate("""(() => {
        const H = window.__heretic;
        const v = H.S.villagers.find(v => v.id === 'mira');
        v.doubt = 58; v.loyalty = 34; v.leverage = true;
        H.api.openVillager(v);
    })()""")
    shot(pg, "08-villager")

    pg.evaluate("window.__heretic.api.openRitual()")
    shot(pg, "09-ritual")

    pg.evaluate("window.__heretic.api.closePanel()")
    pg.evaluate("""(() => {
        const H = window.__heretic;
        H.S.day = 26; H.S.dread = 11; H.S.suspicion = 22;
        H.S.villagers.forEach(v => { v.loyalty = 90; v.suspicion = 8; });
        H.api.showEnding('crown');
    })()""")
    shot(pg, "10-ending-crown")
    pg.evaluate("""(() => {
        const H = window.__heretic;
        H.S.day = 30; H.S.dread = 7; H.S.suspicion = 41;
        H.S.villagers.forEach((v, i) => { v.loyalty = i < 5 ? 72 : 20; });
        H.api.showEnding('quiet');
    })()""")
    shot(pg, "11-ending-quiet")
    pg.evaluate("""(() => {
        const H = window.__heretic;
        H.S.day = 19; H.S.dread = 9; H.S.suspicion = 90;
        H.S.villagers.forEach((v, i) => { v.loyalty = i < 2 ? 60 : 5; });
        H.api.showEnding('burned');
    })()""")
    shot(pg, "12-ending-burned")

    pg.evaluate("document.getElementById('ending').classList.remove('show')")
    pg.wait_for_timeout(400)
    pg.evaluate("localStorage.setItem('little-heretic.save.v2', JSON.stringify({day:12, phase:'night', mana:5, suspicion:18, dread:4, inv:{}, potions:[], villagers:[], nodes:[], ts: Date.now()}))")
    pg.reload(wait_until="load")
    pg.wait_for_timeout(1900)
    shot(pg, "13-title-continue")

    b.close()

print("done")
