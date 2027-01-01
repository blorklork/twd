--[[
  TDW Network — Whitelist, Group Roles, Uniform & Overhead Bridge
  Installed in: ServerScriptService.TDWWhitelist
  Works directly with existing:
    - ServerScriptService.UniformHandler  (reads player.Gender + player.Roles)
    - ServerScriptService.Overhead        (watches player.CurrentRank + player.CurrentDivision)
    - ServerStorage.TDWStorage.Uniforms
    - ServerStorage.TDWStorage.Overheads

  Setup:
    1) Enable Game Settings -> Security -> Allow HTTP Requests
    2) Replace API_BASE with your public forum HTTPS URL
    3) Replace API_KEY with the secret key from Admin Panel -> Roblox API
]]

local HttpService       = game:GetService("HttpService")
local Players           = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService        = game:GetService("RunService")

local API_BASE            = "https://YOUR_FORUM_DOMAIN_OR_URL"
local API_KEY             = "YOUR_ROBLOX_API_KEY_FROM_ADMIN_PANEL"
local ENFORCE_WHITELIST   = true
local ALLOW_STUDIO_BYPASS = true  -- Set false to test kicks inside Studio

local function requestJson(method, path, bodyTable)
	local ok, res = pcall(function()
		local req = {
			Url = API_BASE .. path,
			Method = method,
			Headers = {
				["x-api-key"] = API_KEY,
				["Content-Type"] = "application/json"
			}
		}
		if bodyTable then
			req.Body = HttpService:JSONEncode(bodyTable)
		end
		return HttpService:RequestAsync(req)
	end)

	if not ok or not res.Success then
		warn("[TDW Bridge] Request failed:", method, path, ok and res.StatusCode or res)
		return nil
	end

	local parsedOk, decoded = pcall(function()
		return HttpService:JSONDecode(res.Body)
	end)
	return parsedOk and decoded or nil
end

-- Applies Gender FIRST, then Roles Folder (exact contract expected by UniformHandler)
local function applyForumDataToPlayer(player, data)
	local genderVal = player:FindFirstChild("Gender")
	if not genderVal then
		genderVal = Instance.new("StringValue")
		genderVal.Name = "Gender"
		genderVal.Value = (data and data.gender) or "Male"
		genderVal.Parent = player
	else
		genderVal.Value = (data and data.gender) or genderVal.Value
	end

	local rolesFolder = player:FindFirstChild("Roles")
	if not rolesFolder then
		rolesFolder = Instance.new("Folder")
		rolesFolder.Name = "Roles"
	end

	-- Clear old role tags before repopulating
	for _, child in ipairs(rolesFolder:GetChildren()) do
		child:Destroy()
	end

	-- Populate Roles from forum groups + uniform/rank mappings
	if data and type(data.roles) == "table" then
		for _, roleName in ipairs(data.roles) do
			if type(roleName) == "string" and roleName ~= "" then
				if not rolesFolder:FindFirstChild(roleName) then
					local tag = Instance.new("BoolValue")
					tag.Name = roleName
					tag.Value = true
					tag.Parent = rolesFolder
				end
			end
		end
	end

	-- Parent LAST so UniformHandler's getPlayerRoles() sees all roles atomically
	if not rolesFolder.Parent then
		rolesFolder.Parent = player
	end

	if data then
		player:SetAttribute("TDWForumUser", data.forumUsername or "")
		player:SetAttribute("TDWForumRole", data.role or "member")
		player:SetAttribute("TDWWhitelisted", data.allowed == true)
	end
end

local function onPlayerAdded(player)
	local data = requestJson("GET", "/api/roblox/whitelist/check?userId=" .. tostring(player.UserId))

	if not data then
		if ENFORCE_WHITELIST and not (ALLOW_STUDIO_BYPASS and RunService:IsStudio()) then
			player:Kick("TDW Network: Whitelist API is unreachable. Please try again shortly.")
			return
		end
		warn("[TDW Bridge] API unreachable — continuing as Civilian (Studio bypass).")
		applyForumDataToPlayer(player, { allowed = false, gender = "Male", roles = {} })
		return
	end

	if data.allowed ~= true then
		if ENFORCE_WHITELIST and not (ALLOW_STUDIO_BYPASS and RunService:IsStudio()) then
			local reason = data.reason or "You are not whitelisted for TDW Network."
			player:Kick("TDW Network — Access Denied\n" .. reason .. "\nLink & apply at: " .. API_BASE)
			return
		end
		warn("[TDW Bridge] Player not whitelisted (bypassed in Studio):", player.Name, data.reason)
	end

	applyForumDataToPlayer(player, data)
	print(string.format("[TDW Bridge] Synced %s -> Forum: %s | Roles: %d",
		player.Name,
		tostring(data.forumUsername or "Guest"),
		type(data.roles) == "table" and #data.roles or 0
	))
end

Players.PlayerAdded:Connect(onPlayerAdded)
for _, p in ipairs(Players:GetPlayers()) do
	task.spawn(onPlayerAdded, p)
end

-- In-game verification code handler (TDW-LINK-XXXX)
local verifyFn = ReplicatedStorage:FindFirstChild("TDWVerifyCode")
if not verifyFn then
	verifyFn = Instance.new("RemoteFunction")
	verifyFn.Name = "TDWVerifyCode"
	verifyFn.Parent = ReplicatedStorage
end

verifyFn.OnServerInvoke = function(player, code)
	if typeof(code) ~= "string" or #code < 6 or #code > 32 then
		return { success = false, error = "Invalid code format." }
	end
	local res = requestJson("POST", "/api/roblox/verify", {
		code = code,
		userId = tostring(player.UserId),
		username = player.Name
	})
	if res and res.success then
		-- Re-fetch full roles immediately so uniforms/overhead can sync
		local fresh = requestJson("GET", "/api/roblox/whitelist/check?userId=" .. tostring(player.UserId))
		if fresh then applyForumDataToPlayer(player, fresh) end
	end
	return res or { success = false, error = "Could not reach verification API." }
end

-- Optional server heartbeat (updates live player count on forum homepage)
task.spawn(function()
	while true do
		if API_BASE ~= "https://YOUR_FORUM_DOMAIN_OR_URL" then
			requestJson("POST", "/api/roblox/heartbeat", {
				players = #Players:GetPlayers(),
				servers = 1
			})
		end
		task.wait(45)
	end
end)
