"""Authenticated snapshot for the "Previsão de demanda energética 2" tab, rebuilt by scripts/build_previsao2_base.py.

It names companies (one demand curve per mining operation), so it stays behind the reader dependency like the Empresas tab —
never under public/, which Nginx serves without a session.
"""
from pathlib import Path
from fastapi import APIRouter,Depends
from fastapi.responses import FileResponse
from auth import reader
router=APIRouter(prefix='/api/previsao2')
DATA=Path(__file__).resolve().parents[2]/'data'/'previsao2'
@router.get('')
def previsao2(user=Depends(reader)):
    return FileResponse(DATA/'previsao2.json',media_type='application/json')
