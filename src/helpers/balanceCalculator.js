/**
 * HisabiFY Balance Calculator
 * Calculates month-wise member spending and net positions for the selected month/year.
 * ("Your Position = Total Paid This Month - Fair Share This Month")
 * Settlements move balances (payer +amount, receiver -amount) but never count
 * as spending.
 */

import { memberKey, splitKey, userKey, getPayerKey, isSettlement } from './expenseParties';

export const calculateUserBalances = (
  groups = [],
  groupExpensesMap = {},
  personalExpenses = [],
  userId = null,
  targetMonth = new Date().getMonth(),
  targetYear = new Date().getFullYear()
) => {
  if (!userId) {
    return {
      youAreOwedTotal: 0,
      youOweTotal: 0,
      monthlySpent: 0,
      groupBalancesMap: {},
    };
  }

  let youAreOwedTotal = 0;
  let youOweTotal = 0;
  let monthlySpent = 0;

  // 1. Calculate Personal Spending in Target Month (excluding lending & borrowing)
  personalExpenses.forEach((exp) => {
    if (!exp.date || exp.isDeleted) return;
    const isLendCategory = exp.category === 'lentMoney' || exp.category === 'borrowedMoney';
    const isLendText =
      (exp.description || '').toLowerCase().includes('lent') ||
      (exp.description || '').toLowerCase().includes('borrowed');
    if (isLendCategory || isLendText) return;

    const d = new Date(exp.date);
    if (d.getMonth() === targetMonth && d.getFullYear() === targetYear) {
      monthlySpent += Number(exp.amount || 0);
    }
  });

  const groupBalancesMap = {};

  // 2. Process each group for target month
  groups.forEach((group) => {
    // Filter expenses to target month & year only (Month-wise calculation)
    const expenses = (groupExpensesMap[group._id] || []).filter((e) => {
      if (e.isDeleted) return false;
      const d = e.date ? new Date(e.date) : new Date();
      return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
    });

    // Combine all members (real + dummy guests)
    const allMembers = [
      ...(group.members || []),
      ...(group.dummyMembers || []).map((d) => ({
        _id: d._id,
        dummyId: d._id,
        firstName: d.name,
        lastName: '(Guest)',
        isDummy: true,
      })),
    ];

    // Per-member stats keyed by party key ('u:<id>' / 'd:<id>') so users and
    // guests never collide.
    //   totalSpent:    paid for real expenses this month (settlements excluded)
    //   shareConsumed: own share of real expenses this month (settlements excluded)
    //   netBalance:    paid - owed, settlements included (they move balances)
    const memberStats = {};

    allMembers.forEach((m) => {
      const key = memberKey(m);
      if (!key) return;
      memberStats[key] = {
        member: m,
        totalSpent: 0,
        shareConsumed: 0,
        netBalance: 0,
      };
    });

    const myKey = userKey(String(userId));
    let totalGroupSpend = 0;

    expenses.forEach((exp) => {
      const splits = exp.splitInfo?.splits || [];
      // Incomplete row (no split info): skip instead of guessing an equal split.
      if (splits.length === 0) return;

      const amount = Number(exp.amount || 0);
      const settlement = isSettlement(exp);
      const payerStat = memberStats[getPayerKey(exp)];

      if (payerStat) {
        payerStat.netBalance += amount;
        if (!settlement) payerStat.totalSpent += amount;
      }
      if (!settlement) totalGroupSpend += amount;

      splits.forEach((split) => {
        const key = splitKey(split);
        const splitAmount = Number(split.splittedAmount || 0);
        const stat = memberStats[key];

        if (stat) {
          stat.netBalance -= splitAmount;
          if (!settlement) stat.shareConsumed += splitAmount;
        }

        if (!settlement && key === myKey) {
          monthlySpent += splitAmount;
        }
      });
    });

    // Round away floating-point residue so settled members read "All clear".
    Object.values(memberStats).forEach((stat) => {
      stat.netBalance = Math.round(stat.netBalance * 100) / 100;
    });

    // Logged-in user's position for this month
    const userStat = memberStats[myKey] || { totalSpent: 0, shareConsumed: 0, netBalance: 0 };
    const userNetPosition = userStat.netBalance;

    if (userNetPosition > 0) {
      youAreOwedTotal += userNetPosition;
    } else if (userNetPosition < 0) {
      youOweTotal += Math.abs(userNetPosition);
    }

    // Prepare member balances array for all group members (including logged-in user)
    const allMemberBalances = Object.values(memberStats).map((s) => ({
      key: memberKey(s.member),
      member: s.member,
      totalSpent: s.totalSpent,
      shareConsumed: s.shareConsumed,
      amount: s.netBalance,
      isCurrentUser: memberKey(s.member) === myKey,
    }));

    groupBalancesMap[group._id] = {
      totalGroupSpend,
      userTotalSpent: userStat.totalSpent,
      userShareConsumed: userStat.shareConsumed,
      netBalance: userNetPosition,
      memberBalances: allMemberBalances,
    };
  });

  return {
    youAreOwedTotal,
    youOweTotal,
    monthlySpent,
    groupBalancesMap,
  };
};

export default calculateUserBalances;
