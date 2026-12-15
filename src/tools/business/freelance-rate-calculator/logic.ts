import { ToolError } from '@/lib/errors';
import { formatFixed, formatNumber } from '@/lib/format';
import type { Readout } from '@/lib/readout';
import type { Inputs } from './options';
import { s } from './strings';

export interface RateResult {
  profit: number;
  tax: number;
  revenue: number;
  billableHours: number;
  billableDays: number;
  hourly: number;
  daily: number;
  weekly: number;
}

const MAX_AMOUNT = 1e15;

export function freelanceRate(inputs: Inputs): RateResult {
  if (!(inputs.income >= 0)) throw new ToolError(s.enterIncome);
  if (!(inputs.expenses >= 0)) throw new ToolError(s.enterExpenses);
  if (inputs.income > MAX_AMOUNT || inputs.expenses > MAX_AMOUNT) throw new ToolError(s.tooLarge);
  if (inputs.income + inputs.expenses === 0) throw new ToolError(s.enterSomething);
  if (!(inputs.taxRate >= 0 && inputs.taxRate <= 95)) throw new ToolError(s.enterTax);
  if (!(inputs.weeksOff >= 0 && inputs.weeksOff <= 51)) throw new ToolError(s.enterWeeks);
  if (!(inputs.daysPerWeek >= 0.5 && inputs.daysPerWeek <= 7)) throw new ToolError(s.enterDays);
  if (!(inputs.hoursPerDay >= 0.5 && inputs.hoursPerDay <= 24)) throw new ToolError(s.enterHours);
  if (!(inputs.billable > 0 && inputs.billable <= 100)) throw new ToolError(s.enterBillable);

  // Tax is charged on profit, so the profit has to be grossed up for the tax to leave the goal.
  const profit = inputs.income / (1 - inputs.taxRate / 100);
  const revenue = profit + inputs.expenses;
  const billableHours = (52 - inputs.weeksOff) * inputs.daysPerWeek * inputs.hoursPerDay * (inputs.billable / 100);
  const hourly = revenue / billableHours;
  return {
    profit,
    tax: profit - inputs.income,
    revenue,
    billableHours,
    billableDays: billableHours / inputs.hoursPerDay,
    hourly,
    daily: hourly * inputs.hoursPerDay,
    weekly: hourly * inputs.hoursPerDay * inputs.daysPerWeek,
  };
}

const money = (value: number) => formatFixed(value, 2);

export function freelanceReadout(inputs: Inputs): Readout {
  const result = freelanceRate(inputs);
  return {
    summary: { tone: 'info', text: s.summary(money(result.hourly), money(result.daily)) },
    sections: [
      {
        kind: 'stats',
        stats: [
          { label: s.hourly, value: money(result.hourly) },
          {
            label: s.daily,
            value: money(result.daily),
            hint: s.dailyHint(formatNumber(inputs.hoursPerDay, 2)),
          },
          { label: s.weekly, value: money(result.weekly), hint: s.weeklyHint },
        ],
      },
      {
        kind: 'rows',
        title: s.working,
        rows: [
          { label: s.profitNeeded, value: money(result.profit), mono: true },
          { label: s.taxDue, value: money(result.tax), mono: true },
          { label: s.revenueNeeded, value: money(result.revenue), mono: true },
          {
            label: s.billableHours,
            value: s.hoursValue(formatNumber(result.billableHours, 1)),
            mono: true,
          },
          {
            label: s.billableDays,
            value: s.daysValue(formatNumber(result.billableDays, 1)),
            mono: true,
          },
        ],
      },
    ],
  };
}
