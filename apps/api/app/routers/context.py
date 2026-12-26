from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, UploadFile

from ..services.context import clip, extract_pdf_text

router = APIRouter()


@router.post("/api/context/parse")
async def parse_upload(file: UploadFile = File(...)):
    name = (file.filename or "upload").lower()
    data = await file.read()
    if not data:
        raise HTTPException(400, "Empty file")
    if name.endswith(".pdf"):
        try:
            text = extract_pdf_text(data)
        except Exception as exc:
            raise HTTPException(400, f"Could not read PDF: {exc}") from exc
    else:
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            text = data.decode("latin-1", errors="ignore")
    return {"filename": file.filename, "text": clip(text), "chars": len(text)}
