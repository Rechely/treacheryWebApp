# app.py
import uuid
import random
import os
from dataclasses import dataclass, field
from typing import Dict, List, Optional
from flask import Flask, request, jsonify, render_template, send_from_directory, redirect, url_for

app = Flask(__name__)

GAMES: Dict[str, "Game"] = {}

ROLE_DISTRIBUTION = {
    4: {"seigneur": 1, "traitre": 1, "assassin": 2, "gardien": 0},
    5: {"seigneur": 1, "traitre": 1, "assassin": 2, "gardien": 1},
    6: {"seigneur": 1, "traitre": 1, "assassin": 3, "gardien": 1},
    7: {"seigneur": 1, "traitre": 1, "assassin": 3, "gardien": 2},
    8: {"seigneur": 1, "traitre": 2, "assassin": 3, "gardien": 2},
}

ROLE_FOLDERS = {
    "seigneur": "static/roles/seigneur",
    "traitre": "static/roles/traitre",
    "assassin": "static/roles/assassin",  # Make sure this matches your actual folder name
    "gardien": "static/roles/gardien",
}

@dataclass
class Player:
    id: str
    name: str
    role: Optional[str] = None
    is_admin: bool = False


@dataclass
class Game:
    code: str
    max_players: int
    players: List[Player] = field(default_factory=list)
    started: bool = False
    admin_token: str = field(default_factory=lambda: str(uuid.uuid4()))

def generate_game_code() -> str:
    return "".join(random.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(6))

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/create_game", methods=["POST"])
def create_game():
    data = request.get_json(silent=True) or request.form
    max_players = int(data.get("max_players", "0"))
    admin_name = data.get("admin_name", "").strip()

    if max_players < 2:
        return jsonify({"error": "min 2 players"}), 400
    if not admin_name:
        return jsonify({"error": "admin name required"}), 400

    code = generate_game_code()
    game = Game(code=code, max_players=max_players)

    # Add admin as a player
    admin_player = Player(id=str(uuid.uuid4()), name=admin_name, is_admin=True)
    game.players.append(admin_player)

    GAMES[code] = game

    return jsonify({
        "game_code": code,
        "admin_token": game.admin_token,
        "player_id": admin_player.id
    })

@app.route("/admin/<code>")
def admin_lobby(code):
    game = GAMES.get(code)
    if not game:
        return redirect(url_for("index"))
    return render_template("admin.html", code=code, max_players=game.max_players)

@app.route("/start_game/<code>", methods=["POST"])
def start_game(code):
    game = GAMES.get(code)
    if not game:
        return jsonify({"error": "game not found"}), 404

    admin_token = (request.get_json(silent=True) or {}).get("admin_token")
    if admin_token != game.admin_token:
        return jsonify({"error": "unauthorized"}), 403

    if len(game.players) != game.max_players:
        return jsonify({"error": "not enough players"}), 400

    distribution = ROLE_DISTRIBUTION.get(game.max_players)
    if not distribution:
        return jsonify({"error": "unsupported player count"}), 400

    role_deck = []
    for role, count in distribution.items():
        role_deck.extend([role] * count)

    random.shuffle(role_deck)

    for player, role in zip(game.players, role_deck):
        folder = ROLE_FOLDERS[role]
        if not os.path.exists(folder):
            return jsonify({"error": f"role folder not found: {folder}"}), 500

        files = [f for f in os.listdir(folder) if f.endswith(".png")]
        if not files:
            return jsonify({"error": f"no images found for role {role}"}), 500

        chosen = random.choice(files)
        player.role = f"{role}/{chosen}"
        print(f"Assigned role to {player.name}: {player.role}")

    game.started = True
    return jsonify({"status": "started"})

@app.route("/lobby/<code>")
def lobby(code):
    game = GAMES.get(code)
    if not game:
        return redirect(url_for("index"))
    return render_template("lobby.html", code=code, max_players=game.max_players)

@app.route("/join_game/<code>", methods=["POST"])
def join_game(code):
    game = GAMES.get(code)
    if not game:
        return jsonify({"error": "game not found"}), 404

    data = request.get_json(silent=True) or request.form
    name = data.get("name", "").strip()
    if not name:
        return jsonify({"error": "name required"}), 400

    # Try to find existing player by ID first
    player_id = data.get("player_id")
    existing = None
    if player_id:
        existing = next((p for p in game.players if p.id == player_id), None)

    # Optional fallback: find by name if no player_id provided
    if not existing and not player_id:
        existing = next((p for p in game.players if p.name == name), None)

    # If game already started:
    # - allow rejoin only if the player already exists (by id or name fallback)
    # - block brand new players
    if game.started and not existing:
        return jsonify({"error": "game already started"}), 400

    # Handle rejoin (update name if provided, keep id)
    if existing:
        existing.name = name or existing.name
        return jsonify({"status": "rejoined", "player_id": existing.id})

    # Otherwise, normal join if not started and not full
    if len(game.players) >= game.max_players:
        return jsonify({"error": "game full"}), 400

    pid = str(uuid.uuid4())
    game.players.append(Player(id=pid, name=name, is_admin=False))
    return jsonify({"status": "joined", "player_id": pid})

@app.route("/game_status/<code>", methods=["GET"])
def game_status(code):
    game = GAMES.get(code)
    if not game:
        return jsonify({"error": "game not found"}), 404

    return jsonify({
        "code": game.code,
        "started": game.started,
        "max_players": game.max_players,
        "players": [{"id": p.id, "name": p.name, "is_admin": p.is_admin} for p in game.players],
    })

@app.route("/get_role/<code>/<player_id>", methods=["GET"])
def get_role(code, player_id):
    game = GAMES.get(code)
    if not game or not game.started:
        return jsonify({"error": "not ready"}), 400

    player = next((p for p in game.players if p.id == player_id), None)
    if not player:
        return jsonify({"error": "player not found"}), 404

    return jsonify({"role": player.role})

@app.route("/role/<code>")
def role_page(code):
    game = GAMES.get(code)
    if not game:
        return redirect(url_for("index"))
    return render_template("role.html", code=code)

@app.route("/static/roles/<path:filename>")
def role_file(filename):
    return send_from_directory("static/roles", filename)

if __name__ == "__main__":
    app.run(debug=True)