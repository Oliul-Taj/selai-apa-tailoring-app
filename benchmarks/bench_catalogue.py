"""Reproducible benchmark for Selai Apa v2 garment quote and measurement validation."""
import json, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "v2" / "backend"))
from app.services.catalogue import GARMENTS, quote, check_measurements

NS = [100, 500, 1000, 2500, 5000]

def run():
    g_key = next(iter(GARMENTS.keys()))
    g_spec = GARMENTS[g_key]
    sample_vals = {m: 38.0 for m in getattr(g_spec, "measurements", getattr(g_spec, "fields", []))}
    for _ in range(500):
        quote(g_key, [], True, "self")
        check_measurements(g_key, sample_vals)
    rows = []
    for n in NS:
        t0 = time.perf_counter()
        for _ in range(n):
            quote(g_key, [], True, "self")
            check_measurements(g_key, sample_vals)
        ms = (time.perf_counter() - t0) * 1000.0
        rows.append({"n": n, "ms": round(ms, 2), "rate_per_s": round(n / (ms / 1000.0), 1)})
    print(json.dumps(rows, indent=2))

if __name__ == "__main__":
    run()
