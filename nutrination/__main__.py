import argparse
import errno
from http.client import HTTPConnection, HTTPException
import sqlite3
import webbrowser

from .catalog import build, ensure_catalog
from .server import STATIC, make_server
from .snapshot import EXTRACT, RECENT_DATABASE, prepare_recent


def running_here(port):
    """Réutilise une instance de NutriNation, sans ouvrir un autre service local."""
    client = HTTPConnection("127.0.0.1", port, timeout=1)
    try:
        client.request("GET", "/mark.svg")
        response = client.getresponse()
        return response.status == 200 and response.read(4096) == (STATIC / "mark.svg").read_bytes()
    except (OSError, HTTPException):
        return False
    finally:
        client.close()


def main():
    parser = argparse.ArgumentParser(description="NutriNation • Composer ses repas hors ligne")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true", help="Ouvrir également le navigateur")
    parser.add_argument("--build", action="store_true", help="Reconstruire le catalogue puis quitter")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Le port doit être compris entre 1 et 65535.")
    try:
        print("Vérification du catalogue local… Le premier import prend quelques instants.", flush=True)
        stats = build() if args.build else ensure_catalog()
        print(f"{stats['products']:,} produits disponibles.".replace(",", " "))
        recent = None
        if EXTRACT.exists() and EXTRACT.stat().st_size > 500:
            try:
                print("Vérification de l’édition France 2026…", flush=True)
                _, counts = prepare_recent()
                recent = RECENT_DATABASE
                print(f"{counts['products']:,} références de France en 2026.".replace(",", " "))
            except (OSError, sqlite3.Error, ValueError) as error:
                print(f"Édition récente indisponible. {error}")
        if args.build:
            return
        url = f"http://127.0.0.1:{args.port}/"
        try:
            httpd = make_server(args.port, recent=recent)
        except OSError as error:
            if error.errno == errno.EADDRINUSE and args.open and running_here(args.port):
                print(f"NutriNation est déjà ouvert sur {url}")
                webbrowser.open(url)
                return
            raise
        with httpd:
            print(f"NutriNation • {url} • Ctrl+C pour arrêter", flush=True)
            if args.open:
                webbrowser.open(url)
            httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt de NutriNation.")
    except (OSError, sqlite3.Error, ValueError) as error:
        parser.exit(1, f"Impossible de démarrer NutriNation. {error}\n")


if __name__ == "__main__":
    main()
