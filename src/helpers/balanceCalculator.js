/**
 * Personal spending for one month (lend/borrow records excluded).
 *
 * Group balances and group spending come from the server
 * (GET /group/balances/summary, see redux/balanceSlice.js).
 */

export const isLendBorrowRecord = (exp) => {
  const isLendCategory = exp.category === 'lentMoney' || exp.category === 'borrowedMoney';
  const text = (exp.description || '').toLowerCase();
  return isLendCategory || text.includes('lent') || text.includes('borrowed');
};

export const calculatePersonalMonthSpend = (
  personalExpenses = [],
  targetMonth = new Date().getMonth(),
  targetYear = new Date().getFullYear()
) => {
  let total = 0;
  personalExpenses.forEach((exp) => {
    if (!exp?.date || exp.isDeleted || isLendBorrowRecord(exp)) return;
    const d = new Date(exp.date);
    if (d.getMonth() === targetMonth && d.getFullYear() === targetYear) {
      total += Number(exp.amount || 0);
    }
  });
  return total;
};

export default calculatePersonalMonthSpend;
