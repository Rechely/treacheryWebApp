// --- Create a new game (admin) ---
async function createGame() {
    const maxPlayers = document.getElementById("maxPlayers").value;
    const adminName = document.getElementById("adminName").value.trim();

    const res = await fetch("/create_game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ max_players: parseInt(maxPlayers, 10), admin_name: adminName })
    });
    const data = await res.json();
    const result = document.getElementById("createResult");

    if (data.game_code) {
        result.textContent = `Game code: ${data.game_code}`;
        localStorage.setItem(`admin_token_${data.game_code}`, data.admin_token);
        localStorage.setItem("lastGameCode", data.game_code);
        localStorage.setItem("lastPlayerName", adminName);
        localStorage.setItem("lastRole", "admin");
      
        // ✅ Store admin player_id so they can be redirected to role page
        localStorage.setItem(`player_id_${data.game_code}`, data.player_id);
      
        window.location.href = `/lobby/${data.game_code}`;
    }
    else {
        result.textContent = data.error || "Error creating game";
    }
}

// --- Join a game (player) ---
async function joinGame() {
    const code = document.getElementById("joinCode").value.trim().toUpperCase();
    const name = document.getElementById("playerName").value.trim();

    const stored = localStorage.getItem(`player_id_${code}`);
    const payload = stored ? { name, player_id: stored } : { name };

    const res = await fetch(`/join_game/${code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    const result = document.getElementById("joinResult");

    if (data.player_id) {
        localStorage.setItem(`player_id_${code}`, data.player_id);
        localStorage.setItem("lastGameCode", code);
        localStorage.setItem("lastPlayerName", name);
        localStorage.setItem("lastRole", "player");
        result.textContent = "Joined!";
        window.location.href = `/lobby/${code}`;
    } else {
        result.textContent = data.error || "Error joining";
    }
}

// --- Poll lobby status ---
async function pollLobby(code) {
    try {
        const res = await fetch(`/game_status/${code}`);
        const data = await res.json();

        if (data.error) {
            document.getElementById("lobbyStatus").textContent = data.error;
            return;
        }

        const list = document.getElementById("playerList");
        if (list) {
            list.innerHTML = "";
            data.players.forEach(p => {
                const li = document.createElement("li");
                li.textContent = p.name + (p.is_admin ? " (Admin)" : "");
                list.appendChild(li);
            });
        }

        if (data.started) {
            // Redirect players to role page
            window.location.href = `/role/${code}`;
        }
    } catch (err) {
        console.error("Error polling lobby:", err);
    }
}

// --- Admin: start the game ---
async function startGame(code) {
    const token = localStorage.getItem(`admin_token_${code}`);
    const res = await fetch(`/start_game/${code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ admin_token: token })
    });
    const data = await res.json();
    const result = document.getElementById("adminResult");

    if (data.status === "started") {
        result.textContent = "Game started!";
        // Players will auto-redirect via pollLobby
    } else {
        result.textContent = data.error || "Error starting game";
    }
}

// --- Role reveal (used in role.html) ---
async function loadRole(code) {
    const playerId = localStorage.getItem(`player_id_${code}`);
    const res = await fetch(`/get_role/${code}/${playerId}`);
    const data = await res.json();

    if (data.role) {
        const roleImg = `/static/roles/${data.role}`;
        console.log("Fetched role:", data.role, "Resolved path:", roleImg);
        return roleImg;
    } else {
        console.warn("Role not assigned yet:", data.error);
        return null;
    }
}

// --- Rejoin logic ---
document.addEventListener("DOMContentLoaded", () => {
    const lastCode = localStorage.getItem("lastGameCode");
    const lastName = localStorage.getItem("lastPlayerName");
    const lastRole = localStorage.getItem("lastRole");
    const lastPlayerId = localStorage.getItem(`player_id_${lastCode}`);
  
    if (lastCode && lastName && lastPlayerId) {
      const rejoinSection = document.getElementById("rejoinSection");
      const rejoinBtn = document.getElementById("rejoinBtn");
      const rejoinMsg = document.getElementById("rejoinMsg");
  
      rejoinBtn.textContent = `Rejoin game ${lastCode} as ${lastName}`;
      rejoinMsg.textContent = "You previously joined this game. Click to rejoin quickly.";
      rejoinSection.style.display = "block";
  
      rejoinBtn.addEventListener("click", () => {
        fetch(`/join_game/${lastCode}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: lastName, player_id: lastPlayerId })
        })
        .then(res => res.json())
        .then(data => {
          if (data.player_id || data.status === "rejoined") {
            // ✅ Always go to role page
            window.location.href = `/role/${lastCode}`;
          } else {
            alert("Could not rejoin: " + (data.error || "Unknown error"));
            localStorage.removeItem("lastGameCode");
            localStorage.removeItem("lastPlayerName");
            localStorage.removeItem("lastRole");
            localStorage.removeItem(`player_id_${lastCode}`);
            rejoinSection.style.display = "none";
          }
        });
      });
    }
  });
  