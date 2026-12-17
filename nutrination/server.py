"""Serveur local en lecture seule. Seuls les fichiers de l'interface sont servis."""

import json
import sqlite3
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from .catalog import DATABASE, connect, search

STATIC = Path(__file__).parent / "static"
ASSETS = {
    "/": ("index.html", "text/html"),
    "/app.js": ("app.js", "text/javascript"),
    "/meals.js": ("meals.js", "text/javascript"),
    "/style.css": ("style.css", "text/css"),
    "/mark.svg": ("mark.svg", "image/svg+xml"),
}
# Suggestions issues du fichier d'origine, sans imposer de repas ni de portion.
PICKS = {
    "breakfast": ("3222475712920", "3270190205685", "3276550087038", "27006023",
                  "3033490905392", "3700036900455", "3250390012108", "20229030"),
    "lunch": ("5400112581704", "3270160114870", "3250390024217", "3270190205685",
              "5400101030541", "20229030", "8002105000024", "3033490905392"),
    "dinner": ("5400101030541", "3273120019710", "3256222113425", "20622381",
               "3256220282321", "3276550087038", "3250390024217", "8002105000024"),
    "snack": ("3700036900455", "3033490905392", "3276550087038", "3250390012108",
              "3222475712920", "27006023", "3270190205685", "20229030"),
}
PAGE = 20


def products(db, params):
    query = params.get("q", [""])[0].strip()
    if len(query) > 100:
        raise ValueError("Recherche limitée à 100 caractères.")
    france = params.get("fr", ["0"])[0] == "1"
    if query:
        offset = int(params.get("offset", ["0"])[0])
        if not 0 <= offset <= 500000:
            raise ValueError("Position invalide.")
        rows = search(db, query, france, PAGE + 1, offset)
        return {"items": rows[:PAGE], "more": len(rows) > PAGE}
    codes = PICKS.get(params.get("meal", ["lunch"])[0], PICKS["lunch"])
    rows = []
    for code in codes:
        row = db.execute("SELECT * FROM products WHERE code=?", (code,)).fetchone()
        if row and (not france or row["france"]):
            rows.append(dict(row))
    return {"items": rows, "more": False}


class Handler(BaseHTTPRequestHandler):
    def send_content(self, data, mime, status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; object-src 'none'; "
                         "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Une nouvelle saisie a annulé la recherche.

    def send_json(self, payload, status=200):
        self.send_content(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode(),
                          "application/json", status)

    def do_GET(self):
        port = self.server.server_port
        if self.headers.get("Host") not in {f"127.0.0.1:{port}", f"localhost:{port}"}:
            return self.send_error(403)
        url = urlsplit(self.path)
        if url.path in ASSETS:
            filename, mime = ASSETS[url.path]
            return self.send_content((STATIC / filename).read_bytes(), mime)
        if url.path != "/api/products":
            return self.send_error(404)
        try:
            with closing(connect(self.server.database)) as db:
                self.send_json(products(db, parse_qs(url.query, max_num_fields=8)))
        except ValueError:
            self.send_json({"error": "Paramètres de recherche invalides."}, 400)
        except sqlite3.Error:
            self.send_json({"error": "Catalogue indisponible. Relancez l’import."}, 503)

    def log_request(self, *args):
        # Éviter de consigner les recherches alimentaires dans le terminal.
        pass


def make_server(port, database=DATABASE):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.database = database
    return server
