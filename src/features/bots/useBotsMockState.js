import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  INITIAL_BOTS,
  INITIAL_EXCHANGE_ACCOUNTS,
  INITIAL_NOTIFICATION_DESTINATIONS,
  INITIAL_NOTIFICATION_LEVELS,
  findLivePairConflict,
  validateBotLaunch,
} from "./botsModel";
import { previewBotStart } from "@/components/common/minimumBalancePreview";
import { exchangeExitLimitQuote, formatExchangeLabel, money } from "./botsDisplay";
import {
  INITIAL_PORTFOLIOS,
  PORTFOLIO_DEMO_ACCOUNTS,
  PORTFOLIO_DEMO_BOTS,
  PORTFOLIO_DEMO_DELETED_BOTS,
  PORTFOLIO_DEMO_UNAVAILABLE,
} from "./portfolios/portfolioDemoData";
import { createPortfolioActions } from "./portfolios/portfolioActions";

const makeId = (prefix) => `${prefix}-${globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)}`;
const now = () => new Date().toISOString();

function addEvent(bot, text) {
  return {
    ...bot,
    updatedAt: now(),
    events: [{ id: makeId("event"), at: now(), text }, ...(bot.events || [])],
  };
}

export function useBotsMockState() {
  const [data, setData] = useState(() => ({
    bots: [...INITIAL_BOTS, ...PORTFOLIO_DEMO_BOTS],
    accounts: [...INITIAL_EXCHANGE_ACCOUNTS, ...PORTFOLIO_DEMO_ACCOUNTS],
    // Bot Portfolios: deleted members keep their history (BR-11); statistics may be missing until Retry (BR-12).
    deletedBots: PORTFOLIO_DEMO_DELETED_BOTS,
    portfolios: INITIAL_PORTFOLIOS,
    statsUnavailable: PORTFOLIO_DEMO_UNAVAILABLE,
    statsRetrying: [],
    notificationDestinations: INITIAL_NOTIFICATION_DESTINATIONS.map((item) => ({ ...item })),
    notificationLevels: structuredClone(INITIAL_NOTIFICATION_LEVELS),
  }));
  const dataRef = useRef(data);
  const timers = useRef(new Set());

  const commit = useCallback((update) => {
    const next = update(dataRef.current);
    dataRef.current = next;
    setData(next);
    return next;
  }, []);

  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  }, []);

  const schedule = useCallback((callback, delay) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      callback();
    }, delay);
    timers.current.add(timer);
  }, []);

  const connectAccount = useCallback(({ name, exchange, market, owner }) => {
    const trimmed = name?.trim();
    if (!trimmed) return { error: "Enter a connection name." };
    if (dataRef.current.accounts.some((item) => item.owner === owner && item.name.toLowerCase() === trimmed.toLowerCase())) {
      return { error: "Use a distinct connection name." };
    }
    const account = {
      id: makeId("account"), name: trimmed, exchange, market,
      owner, status: "Ready",
    };
    commit((prev) => ({ ...prev, accounts: [...prev.accounts, account] }));
    return { account };
  }, [commit]);

  const launchBot = useCallback(({ source, name, description, mode, capital, stakeMode, stakeValue, accountId, owner }) => {
    const error = validateBotLaunch({
      source, name, mode, capital, maxOpenTrades: 1, stakeMode, stakeValue, accountId, accounts: dataRef.current.accounts, owner,
    });
    if (error) return { error };
    const account = mode === "Live"
      ? dataRef.current.accounts.find((item) => item.id === accountId) || null
      : null;
    const preview = previewBotStart({
      bot: { mode, capital: Number(capital), stakeMode, stakeValue: Number(stakeValue) },
      strategy: source,
      account,
    });
    if (!preview.ready) return { error: preview.hint };
    const createdAt = now();
    const bot = {
      id: makeId("bot"), name: name.trim(), description: description?.trim() || "", source: structuredClone(source), owner, mode,
      accountId: accountId || null, feeSource: accountId ? "account" : "exchange",
      capital: Number(capital), stakeMode: stakeMode || source.params.stakeMode,
      stakeValue: Number(stakeValue ?? source.params.stakeValue), maxOpenTrades: 1,
      status: "Ready for start", realizedPnl: 0,
      createdAt, startedAt: null, updatedAt: createdAt, lastHeartbeatAt: null, stoppedAt: null, stopIntent: null,
      orders: [], positions: [], trades: [], closedTradeCount: 0, winRate: null,
      events: [{ id: makeId("event"), at: createdAt, text: `Bot created in ${mode} mode. Awaiting manual start.` }],
    };
    commit((prev) => ({ ...prev, bots: [bot, ...prev.bots] }));
    return { bot };
  }, [commit]);

  const startBot = useCallback((id) => {
    const current = dataRef.current;
    const bot = current.bots.find((item) => item.id === id);
    if (!bot || bot.status !== "Ready for start") return "Only a never-started bot can be started.";
    const account = current.accounts.find((item) => item.id === bot.accountId) || null;
    const preview = previewBotStart({ bot, strategy: bot.source, account });
    if (!preview.ready) return preview.hint;
    const conflict = findLivePairConflict(current.bots, bot);
    if (conflict) return `Live pair ${bot.source.params.pair} is already occupied by ${conflict.name} on this account.`;
    commit((prev) => ({ ...prev, bots: prev.bots.map((item) => item.id === id
      ? addEvent({ ...item, status: "Starting" }, "Manual start requested. Preparing bot.") : item) }));
    schedule(() => commit((prev) => ({
      ...prev,
      bots: prev.bots.map((item) => item.id === id && item.status === "Starting"
        ? addEvent({ ...item, status: "Running", startedAt: item.startedAt || now(), lastHeartbeatAt: now() }, "Preparation complete. Bot is running. Runtime contact is simulated in this preview.")
        : item),
    })), 1400);
    return null;
  }, [commit, schedule]);

  const pauseBot = useCallback((id) => {
    const bot = dataRef.current.bots.find((item) => item.id === id);
    if (!bot || bot.status !== "Running") return "Only a running bot can be paused.";
    commit((prev) => ({
      ...prev,
      bots: prev.bots.map((item) => item.id === id
        ? addEvent({ ...item, status: "Paused" }, "New entries paused. Existing trades remain strategy-managed.")
        : item),
    }));
    return null;
  }, [commit]);

  const stopBot = useCallback((id) => {
    const bot = dataRef.current.bots.find((item) => item.id === id);
    if (!bot || !["Running", "Paused"].includes(bot.status)) return "Only a running or paused bot can be stopped.";
    commit((prev) => ({
      ...prev,
      bots: prev.bots.map((item) => item.id === id
        ? addEvent({ ...item, status: "Stopped", stoppedAt: now() }, "Bot automation stopped. Remaining trades require manual attention.")
        : item),
    }));
    return null;
  }, [commit]);

  const resumeBot = useCallback((id) => {
    const bot = dataRef.current.bots.find((item) => item.id === id);
    if (!bot || !["Paused", "Stopped"].includes(bot.status)) return "Only a paused or stopped bot can be resumed.";
    const conflict = findLivePairConflict(dataRef.current.bots, bot);
    if (conflict) return `Live pair ${bot.source.params.pair} is already occupied by ${conflict.name} on this account.`;
    commit((prev) => ({ ...prev, bots: prev.bots.map((item) => item.id === id
      ? addEvent({ ...item, status: "Starting", stoppedAt: null }, "Resume requested. Reviewing current positions and orders.") : item) }));
    schedule(() => commit((prev) => ({
      ...prev,
      bots: prev.bots.map((item) => item.id === id && item.status === "Starting"
        ? addEvent({ ...item, status: "Running", lastHeartbeatAt: now() }, "Preview resume complete. Runtime contact is simulated; no exchange orders are performed.") : item),
    })), 1400);
    return null;
  }, [commit, schedule]);

  const deleteBot = useCallback((id) => {
    const bot = dataRef.current.bots.find((item) => item.id === id);
    if (!bot || bot.status !== "Ready for start" || bot.startedAt) return "Only a never-started bot can be deleted.";
    commit((prev) => ({
      ...prev,
      bots: prev.bots.filter((item) => item.id !== id),
      deletedBots: prev.portfolios.some((portfolio) => portfolio.botIds.includes(id))
        ? [...prev.deletedBots, { ...bot, deletedAt: now() }]
        : prev.deletedBots,
    }));
    return null;
  }, [commit]);

  const recordManualExit = useCallback(({ botId, positionId, action, partialPct }) => {
    const bot = dataRef.current.bots.find((item) => item.id === botId);
    if (!bot || !["Running", "Paused", "Stopped"].includes(bot.status)) return "Manual action is unavailable in this state.";
    const position = bot.positions?.find((item) => item.id === positionId);
    if (!position) return "Open trade not found.";
    if (!["market", "limit", "partial"].includes(action)) return "Select an exit action.";
    const quote = action === "limit" ? exchangeExitLimitQuote(position) : null;
    if (action === "limit" && quote == null) return "Exchange quote is unavailable for this trade.";
    if (action === "partial" && !(Number(partialPct) > 0 && Number(partialPct) < 100)) return "Enter a percentage between 0 and 100.";
    const exchangeLabel = formatExchangeLabel(bot.source?.params?.exchange);
    const label = action === "market"
      ? "Force exit market"
      : action === "limit"
        ? `Exit limit at ${money(quote)}${exchangeLabel ? ` · ${exchangeLabel}` : ""}`
        : `Exit partial ${partialPct}%`;
    commit((prev) => ({ ...prev, bots: prev.bots.map((item) => item.id === botId
      ? addEvent({ ...item, positions: item.positions.map((position) => position.id === positionId
        ? { ...position, manualExitPreview: label } : position) }, `${label} preview recorded for ${positionId}. No order was sent.`)
      : item) }));
    return null;
  }, [commit]);

  const connectTelegramDestination = useCallback(({ botId, owner, name, token, chatType, chatId }) => {
    const bot = dataRef.current.bots.find((item) => item.id === botId);
    if (!bot || bot.owner !== owner) return { error: "Only the bot owner can manage notifications." };
    const trimmedName = name?.trim();
    const trimmedChatId = chatId?.trim();
    if (!trimmedName) return { error: "Enter a destination name." };
    if (!token?.trim()) return { error: "Enter a fictional Telegram bot token for this preview." };
    if (!["private", "group"].includes(chatType)) return { error: "Select a chat type." };
    if (!/^-?\d+$/.test(trimmedChatId || "")) return { error: "Enter a numeric Telegram chat ID." };
    if (dataRef.current.notificationDestinations.some((item) => item.owner === owner && item.name.toLowerCase() === trimmedName.toLowerCase())) {
      return { error: "Use a distinct destination name." };
    }
    // The preview never stores or sends the entered token. A real connection needs a backend secret vault and verification API.
    const destination = {
      id: makeId("telegram"), owner, name: trimmedName, type: "Telegram",
      chatType, chatId: trimmedChatId, status: "Preview connected",
      lastSuccessAt: null, lastError: null,
    };
    commit((prev) => ({
      ...prev,
      notificationDestinations: [...prev.notificationDestinations, destination],
      notificationLevels: {
        ...prev.notificationLevels,
        [botId]: { ...prev.notificationLevels[botId], [destination.id]: "Important" },
      },
    }));
    return { destination };
  }, [commit]);

  const setBotNotificationLevel = useCallback(({ botId, destinationId, owner, level }) => {
    const bot = dataRef.current.bots.find((item) => item.id === botId);
    const destination = dataRef.current.notificationDestinations.find((item) => item.id === destinationId);
    if (!bot || bot.owner !== owner || !destination || destination.owner !== owner) return "Destination unavailable.";
    if (!["Critical", "Important", "All", "Off"].includes(level)) return "Select a notification level.";
    commit((prev) => ({
      ...prev,
      notificationLevels: {
        ...prev.notificationLevels,
        [botId]: { ...prev.notificationLevels[botId], [destinationId]: level },
      },
    }));
    return null;
  }, [commit]);

  const sendTestNotification = useCallback(({ botId, destinationId, owner }) => {
    const bot = dataRef.current.bots.find((item) => item.id === botId);
    const destination = dataRef.current.notificationDestinations.find((item) => item.id === destinationId);
    if (!bot || bot.owner !== owner || !destination || destination.owner !== owner || destination.status !== "Preview connected") {
      return "Destination unavailable.";
    }
    commit((prev) => ({
      ...prev,
      notificationDestinations: prev.notificationDestinations.map((item) => item.id === destinationId
        ? { ...item, lastSuccessAt: now(), lastError: null }
        : item),
    }));
    return null;
  }, [commit]);

  const removeNotificationDestination = useCallback(({ destinationId, owner }) => {
    const destination = dataRef.current.notificationDestinations.find((item) => item.id === destinationId);
    if (!destination || destination.owner !== owner) return "Destination unavailable.";
    commit((prev) => {
      const notificationLevels = Object.fromEntries(Object.entries(prev.notificationLevels).map(([botId, levels]) => {
        const { [destinationId]: _removed, ...remaining } = levels;
        return [botId, remaining];
      }));
      return {
        ...prev,
        notificationDestinations: prev.notificationDestinations.filter((item) => item.id !== destinationId),
        notificationLevels,
      };
    });
    return null;
  }, [commit]);

  const portfolioActions = useMemo(
    () => createPortfolioActions({ dataRef, commit, schedule }),
    [commit, schedule],
  );

  return { ...data, ...portfolioActions, connectAccount, launchBot, startBot, pauseBot, stopBot, resumeBot, deleteBot, recordManualExit, connectTelegramDestination, setBotNotificationLevel, sendTestNotification, removeNotificationDestination };
}
