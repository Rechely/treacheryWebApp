// static/app.js

// --- Create a new game (admin) ---
async function createGame() {
    const maxPlayers = document.getElementById("maxPlayers").value;
    const res = await fetch("/create_game", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ max_players: parseInt(maxPlayers, 10) })
    });
    const data = await res.json();
    const result = document.getElementById("createResult");
  
    if (data.game_code) {
      result.textContent = `Game code: ${data.game_code}`;
      // Persist admin token for start action
      localStorage.setItem(`admin_token_${data.game_code}`, data.admin_token);
      // Navigate to admin lobby
      window.location.href = `/admin/${data.game_code}`;
    } else {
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
          li.textContent = p.name;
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