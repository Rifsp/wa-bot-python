from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
from contextlib import asynccontextmanager
from whatsapp import WhatsAppClient

wa: WhatsAppClient | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global wa
    wa = WhatsAppClient()
    await wa.start()
    yield
    await wa.close()


app = FastAPI(
    title="WhatsApp API",
    description="API untuk kirim pesan WhatsApp via Playwright",
    lifespan=lifespan,
)


class WARequest(BaseModel):
    nomor: str
    pesan: str


class WAResponse(BaseModel):
    status: str
    message: str


@app.get("/")
async def root():
    return {"status": "ok", "message": "WhatsApp API siap digunakan"}


@app.get("/qr")
async def qr_code():
    if wa.authenticated:
        return {"status": "ok", "message": "WhatsApp sudah login"}
    qr = await wa.get_qr_bytes()
    if qr is None:
        return {"status": "error", "message": "Gagal mengambil QR code"}
    return Response(content=qr, media_type="image/png")


@app.get("/auth-status")
async def auth_status():
    return {"authenticated": wa.authenticated}


@app.post("/send", response_model=WAResponse)
async def send_message(req: WARequest):
    if not wa.authenticated:
        raise HTTPException(
            status_code=401,
            detail="WhatsApp belum login. Akses /qr untuk scan QR code",
        )
    try:
        nomor = req.nomor.replace("+", "").replace(" ", "").replace("-", "")
        if not nomor.startswith("62"):
            nomor = "62" + nomor.lstrip("0")
        await wa.send_message(nomor, req.pesan)
        return WAResponse(status="ok", message="Pesan berhasil dikirim")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
