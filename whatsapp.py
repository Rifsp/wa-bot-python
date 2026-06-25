from playwright.async_api import async_playwright
import os
from urllib.parse import quote


class WhatsAppClient:
    def __init__(self, user_data_dir: str = "./whatsapp-session"):
        self.user_data_dir = os.path.abspath(user_data_dir)
        self.playwright = None
        self.browser = None
        self.page = None
        self._authenticated = False

    async def start(self):
        self.playwright = await async_playwright().start()
        self.browser = await self.playwright.chromium.launch_persistent_context(
            user_data_dir=self.user_data_dir,
            headless=True,
            args=["--no-sandbox", "--disable-setuid-sandbox"],
        )
        self.page = self.browser.pages[0] if self.browser.pages else await self.browser.new_page()
        await self.page.goto("https://web.whatsapp.com")
        await self._check_auth()

    async def _check_auth(self):
        try:
            await self.page.wait_for_selector("#pane-side", timeout=5000)
            self._authenticated = True
        except Exception:
            self._authenticated = False

    @property
    def authenticated(self) -> bool:
        return self._authenticated

    async def wait_for_auth(self, timeout: int = 60) -> bool:
        try:
            await self.page.wait_for_selector("#pane-side", timeout=timeout * 1000)
            self._authenticated = True
            return True
        except Exception:
            return False

    async def get_qr_bytes(self) -> bytes | None:
        if self._authenticated:
            return None
        await self.page.goto("https://web.whatsapp.com")
        try:
            canvas = await self.page.wait_for_selector("canvas", timeout=15000)
            return await canvas.screenshot(type="png")
        except Exception:
            return None

    async def send_message(self, phone: str, message: str):
        if not self._authenticated:
            raise Exception("WhatsApp belum login. Scan QR code dulu di /qr")

        encoded = quote(message)
        url = f"https://web.whatsapp.com/send?phone={phone}&text={encoded}"
        await self.page.goto(url)
        await self.page.wait_for_timeout(4000)

        send_btn = await self.page.query_selector('button[data-testid="compose-btn-send"]')
        if send_btn:
            await send_btn.click()
        else:
            await self.page.keyboard.press("Enter")

        await self.page.wait_for_timeout(2000)

    async def close(self):
        if self.browser:
            await self.browser.close()
        if self.playwright:
            await self.playwright.stop()
