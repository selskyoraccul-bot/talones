--[[
  ServerScriptService: скрипт показывает все номера талонов из API.

  Перед игрой:
  1) Home → Game Settings → Security → включите "Allow HTTP requests".
  2) В API_TICKETS укажите URL вида https://ваш-сервер/api/tickets (тот же хост, что и мини-приложение).
  3) В Roblox: домен должен быть в списке разрешённых для HttpService (настройки игры).

  Скрипт создаёт ScreenGui у каждого игрока и обновляет список раз в POLL_SEC секунд.
]]

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")

-- URL JSON: { "numbers": [1, 2, 3] }
local API_TICKETS = "https://YOUR-DOMAIN/api/tickets"
local POLL_SEC = 10

local boards = {}

local function fetchNumbers()
	local ok, res = pcall(function()
		return HttpService:GetAsync(API_TICKETS)
	end)
	if not ok or type(res) ~= "string" then
		return nil
	end
	local ok2, data = pcall(function()
		return HttpService:JSONDecode(res)
	end)
	if not ok2 or type(data) ~= "table" or type(data.numbers) ~= "table" then
		return nil
	end
	return data.numbers
end

local function clearTicketRows(scroll)
	for _, c in ipairs(scroll:GetChildren()) do
		if c:IsA("TextLabel") then
			c:Destroy()
		end
	end
end

local function fillTickets(scroll, numbers)
	clearTicketRows(scroll)
	for i, num in ipairs(numbers) do
		local row = Instance.new("TextLabel")
		row.Name = "Ticket_" .. tostring(i)
		row.Size = UDim2.new(1, 0, 0, 34)
		row.BackgroundColor3 = Color3.fromRGB(42, 46, 58)
		row.BorderSizePixel = 0
		row.Font = Enum.Font.GothamMedium
		row.TextSize = 16
		row.TextColor3 = Color3.fromRGB(235, 236, 240)
		row.Text = "  № " .. tostring(num)
		row.TextXAlignment = Enum.TextXAlignment.Left
		row.LayoutOrder = i
		row.Parent = scroll
		local c = Instance.new("UICorner")
		c.CornerRadius = UDim.new(0, 8)
		c.Parent = row
	end
end

local function createGui(player)
	local pg = player:WaitForChild("PlayerGui")
	local existing = pg:FindFirstChild("TalonTicketBoard")
	if existing then
		local main = existing:FindFirstChild("Main")
		local scroll = main and main:FindFirstChild("List")
		local status = main and main:FindFirstChild("Status")
		if scroll and status and scroll:IsA("ScrollingFrame") and status:IsA("TextLabel") then
			boards[player] = { scroll = scroll, status = status }
		end
		return existing
	end

	local sg = Instance.new("ScreenGui")
	sg.Name = "TalonTicketBoard"
	sg.ResetOnSpawn = false
	sg.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	sg.IgnoreGuiInset = true
	sg.Parent = pg

	local main = Instance.new("Frame")
	main.Name = "Main"
	main.Size = UDim2.new(0, 300, 0, 420)
	main.Position = UDim2.new(1, -320, 0.5, -210)
	main.AnchorPoint = Vector2.new(1, 0.5)
	main.BackgroundColor3 = Color3.fromRGB(28, 30, 38)
	main.BorderSizePixel = 0
	main.Parent = sg

	local mc = Instance.new("UICorner")
	mc.CornerRadius = UDim.new(0, 14)
	mc.Parent = main

	local title = Instance.new("TextLabel")
	title.Name = "Title"
	title.Size = UDim2.new(1, -24, 0, 40)
	title.Position = UDim2.new(0, 12, 0, 8)
	title.BackgroundTransparency = 1
	title.Font = Enum.Font.GothamBold
	title.TextSize = 20
	title.TextColor3 = Color3.fromRGB(245, 246, 250)
	title.Text = "Талоны в очереди"
	title.TextXAlignment = Enum.TextXAlignment.Left
	title.Parent = main

	local status = Instance.new("TextLabel")
	status.Name = "Status"
	status.Size = UDim2.new(1, -24, 0, 22)
	status.Position = UDim2.new(0, 12, 0, 44)
	status.BackgroundTransparency = 1
	status.Font = Enum.Font.Gotham
	status.TextSize = 13
	status.TextColor3 = Color3.fromRGB(160, 165, 180)
	status.Text = "Загрузка…"
	status.TextXAlignment = Enum.TextXAlignment.Left
	status.Parent = main

	local scroll = Instance.new("ScrollingFrame")
	scroll.Name = "List"
	scroll.Size = UDim2.new(1, -24, 1, -86)
	scroll.Position = UDim2.new(0, 12, 0, 72)
	scroll.BackgroundColor3 = Color3.fromRGB(20, 22, 28)
	scroll.BorderSizePixel = 0
	scroll.ScrollBarThickness = 6
	scroll.ScrollBarImageColor3 = Color3.fromRGB(90, 95, 110)
	scroll.CanvasSize = UDim2.new(0, 0, 0, 0)
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
	scroll.ScrollingDirection = Enum.ScrollingDirection.Y
	scroll.Parent = main

	local sc = Instance.new("UICorner")
	sc.CornerRadius = UDim.new(0, 10)
	sc.Parent = scroll

	local layout = Instance.new("UIListLayout")
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Padding = UDim.new(0, 6)
	layout.Parent = scroll

	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, 10)
	pad.PaddingBottom = UDim.new(0, 10)
	pad.PaddingLeft = UDim.new(0, 10)
	pad.PaddingRight = UDim.new(0, 10)
	pad.Parent = scroll

	boards[player] = { scroll = scroll, status = status }
	return sg
end

local function setStatus(player, text, isErr)
	local b = boards[player]
	if not b or not b.status then
		return
	end
	b.status.Text = text
	b.status.TextColor3 = isErr and Color3.fromRGB(255, 120, 120) or Color3.fromRGB(160, 165, 180)
end

local function refreshAll()
	local nums = fetchNumbers()
	if not nums then
		for pl in pairs(boards) do
			if pl.Parent then
				setStatus(pl, "Нет связи с сервером", true)
			end
		end
		return
	end
	for pl, b in pairs(boards) do
		if pl.Parent and b.scroll then
			fillTickets(b.scroll, nums)
			setStatus(pl, "Всего: " .. #nums .. "  ·  обновлено", false)
		end
	end
end

local function onPlayer(player)
	task.spawn(function()
		createGui(player)
		refreshAll()
	end)
end

for _, p in Players:GetPlayers() do
	onPlayer(p)
end
Players.PlayerAdded:Connect(onPlayer)

Players.PlayerRemoving:Connect(function(p)
	boards[p] = nil
end)

task.spawn(function()
	while true do
		task.wait(POLL_SEC)
		refreshAll()
	end
end)
