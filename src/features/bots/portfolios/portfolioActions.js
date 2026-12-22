import {
  PORTFOLIO_TEXT,
  botCurrency,
  canCreatePortfolio,
  canManagePortfolio,
  validateAddBots,
  validatePortfolioFields,
} from "./portfolioModel";

const makeId = (prefix) => `${prefix}-${globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)}`;
const now = () => new Date().toISOString();

/**
 * Portfolio mutations for the bots mock store. Every action re-checks the rules,
 * the way the backend would for a direct API call (section 9).
 */
export function createPortfolioActions({ dataRef, commit, schedule }) {
  const find = (id) => dataRef.current.portfolios.find((item) => item.id === id) || null;
  const patch = (id, update) => commit((prev) => ({
    ...prev,
    portfolios: prev.portfolios.map((item) => (item.id === id ? { ...item, ...update(item), updatedAt: now() } : item)),
  }));

  const createPortfolio = ({ name, description, mode, viewer }) => {
    const { portfolios } = dataRef.current;
    if (!canCreatePortfolio(portfolios, viewer.login)) return { error: PORTFOLIO_TEXT.portfolioLimit };
    const errors = validatePortfolioFields({ name, description, mode }, { portfolios, owner: viewer.login });
    if (Object.keys(errors).length) return { errors };
    const at = now();
    const portfolio = {
      id: makeId("pf"), name: name.trim(), description: (description || "").trim(), mode,
      currency: null, owner: viewer.login, botIds: [], createdAt: at, updatedAt: at,
    };
    commit((prev) => ({ ...prev, portfolios: [portfolio, ...prev.portfolios] }));
    return { portfolio };
  };

  const updatePortfolio = ({ id, name, description, viewer }) => {
    const portfolio = find(id);
    if (!portfolio) return { error: PORTFOLIO_TEXT.notFound };
    if (!canManagePortfolio(portfolio, viewer)) return { error: PORTFOLIO_TEXT.noAccess };
    const errors = validatePortfolioFields({ name, description }, {
      portfolios: dataRef.current.portfolios, owner: portfolio.owner, editingId: id, requireMode: false,
    });
    if (Object.keys(errors).length) return { errors };
    patch(id, () => ({ name: name.trim(), description: (description || "").trim() }));
    return { portfolio: find(id) };
  };

  const deletePortfolio = ({ id, viewer }) => {
    const portfolio = find(id);
    if (!portfolio) return PORTFOLIO_TEXT.notFound;
    if (!canManagePortfolio(portfolio, viewer)) return PORTFOLIO_TEXT.noAccess;
    // BR-16: bots are not touched.
    commit((prev) => ({ ...prev, portfolios: prev.portfolios.filter((item) => item.id !== id) }));
    return null;
  };

  const addBotsToPortfolio = ({ portfolioId, botIds, viewer }) => {
    const portfolio = find(portfolioId);
    const { bots } = dataRef.current;
    const error = validateAddBots({ portfolio, botIds, bots, viewer });
    if (error) return { error };
    const unique = [...new Set(botIds)];
    const currency = portfolio.currency || botCurrency(bots.find((bot) => bot.id === unique[0]));
    patch(portfolioId, (item) => ({ botIds: [...item.botIds, ...unique], currency: item.currency || currency }));
    return { added: unique.length };
  };

  const removeBotFromPortfolio = ({ portfolioId, botId, viewer }) => {
    const portfolio = find(portfolioId);
    if (!portfolio) return PORTFOLIO_TEXT.notFound;
    if (!canManagePortfolio(portfolio, viewer)) return PORTFOLIO_TEXT.noAccess;
    if (!portfolio.botIds.includes(botId)) return "This bot is not in the portfolio.";
    patch(portfolioId, (item) => {
      const remaining = item.botIds.filter((id) => id !== botId);
      return { botIds: remaining, currency: remaining.length ? item.currency : null }; // BR-3
    });
    return null;
  };

  /** Retry statistics for members without data. The preview "receives" them after a short delay. */
  const retryPortfolioStats = (portfolioId) => {
    const portfolio = find(portfolioId);
    if (!portfolio) return;
    const ids = portfolio.botIds.filter((id) => dataRef.current.statsUnavailable.includes(id));
    if (!ids.length) return;
    commit((prev) => ({ ...prev, statsRetrying: [...new Set([...prev.statsRetrying, ...ids])] }));
    schedule(() => commit((prev) => ({
      ...prev,
      statsUnavailable: prev.statsUnavailable.filter((id) => !ids.includes(id)),
      statsRetrying: prev.statsRetrying.filter((id) => !ids.includes(id)),
    })), 900);
  };

  return { createPortfolio, updatePortfolio, deletePortfolio, addBotsToPortfolio, removeBotFromPortfolio, retryPortfolioStats };
}
