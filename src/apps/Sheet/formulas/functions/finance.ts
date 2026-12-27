import { type Evaluator } from '../helpers/Evaluator';
import { fail, isError, type Scalar, type Value } from '../helpers/values';
import { define, each, type FunctionDefinitions, getNumbers } from './define';

const ITERATIONS_MAX = 100;
const PRECISION = 1e-10;
const TYPE = 'The type is 1 if they are paid at the start of the periods';

export const FINANCIAL_FUNCTIONS: FunctionDefinitions = {
  FV: define(
    'rate, count, payment, [present_value], [type]',
    `Future value of regular payments. ${TYPE}`,
    each(['number', 'number', 'number', 'number?', 'number?'], getFutureValue),
  ),
  IPMT: define(
    'rate, period, count, present_value, [future_value], [type]',
    `Interest in one of the payments of a loan. ${TYPE}`,
    each(
      ['number', 'number', 'number', 'number', 'number?', 'number?'],
      getInterest,
    ),
  ),
  IRR: define(
    'values, [guess]',
    'Rate that makes regular payments and incomes worth nothing',
    ([values, guess], evaluator) => {
      const numbers = getNumbers([values], evaluator);

      if (
        !numbers.some((value) => value > 0) ||
        !numbers.some((value) => value < 0)
      ) {
        fail('#NUM!');
      }
      return solve(
        (rate) => getPresentValue(rate, numbers),
        getGuess(guess, evaluator),
      );
    },
  ),
  NPER: define(
    'rate, payment, present_value, [future_value], [type]',
    `Number of payments. ${TYPE}`,
    each(
      ['number', 'number', 'number', 'number?', 'number?'],
      (rate, payment, presentValue, futureValue = 0, type = 0) => {
        if (rate === 0) {
          return -(presentValue + futureValue) / payment;
        }
        const total = (payment * (type ? 1 + rate : 1)) / rate;

        return (
          Math.log((total - futureValue) / (total + presentValue)) /
          Math.log(1 + rate)
        );
      },
    ),
  ),
  NPV: define(
    'rate, value, …',
    'Present value of regular payments and incomes, the first one after one period',
    ([rate, ...values], evaluator) => {
      const numbers = getNumbers(values, evaluator);

      return each(['number'], (periodRate) =>
        getPresentValue(periodRate, [0, ...numbers]),
      )([rate], evaluator);
    },
  ),
  PMT: define(
    'rate, count, present_value, [future_value], [type]',
    `Regular payment of a loan. ${TYPE}`,
    each(['number', 'number', 'number', 'number?', 'number?'], getPayment),
  ),
  PPMT: define(
    'rate, period, count, present_value, [future_value], [type]',
    `Part of one of the payments of a loan that is not interest. ${TYPE}`,
    each(
      ['number', 'number', 'number', 'number', 'number?', 'number?'],
      (rate, period, count, presentValue, futureValue, type) =>
        getPayment(rate, count, presentValue, futureValue, type) -
        getInterest(rate, period, count, presentValue, futureValue, type),
    ),
  ),
  PV: define(
    'rate, count, payment, [future_value], [type]',
    `Present value of regular payments. ${TYPE}`,
    each(
      ['number', 'number', 'number', 'number?', 'number?'],
      (rate, count, payment, futureValue = 0, type = 0) => {
        if (rate === 0) {
          return -(futureValue + payment * count);
        }
        const growth = (1 + rate) ** count;

        return -(
          (futureValue +
            payment * (type ? 1 + rate : 1) * ((growth - 1) / rate)) /
          growth
        );
      },
    ),
  ),
  RATE: define(
    'count, payment, present_value, [future_value], [type], [guess]',
    `Rate of a loan for each period. ${TYPE}`,
    each(
      ['number', 'number', 'number', 'number?', 'number?', 'number?'],
      (count, payment, presentValue, futureValue = 0, type = 0, guess = 0.1) =>
        solve(
          (rate) =>
            getFutureValue(rate, count, payment, presentValue, type) -
            futureValue,
          guess,
        ),
    ),
  ),
};

function getFutureValue(
  rate: number,
  count: number,
  payment: number,
  presentValue = 0,
  type = 0,
): number {
  if (rate === 0) {
    return -(presentValue + payment * count);
  }
  const growth = (1 + rate) ** count;

  return -(
    presentValue * growth +
    payment * (type ? 1 + rate : 1) * ((growth - 1) / rate)
  );
}

function getGuess(value: Value, evaluator: Evaluator): number {
  const guess: Scalar = evaluator.toSingle(value);

  if (isError(guess)) {
    fail(guess.error);
  }
  return typeof guess === 'number' ? guess : 0.1;
}

function getInterest(
  rate: number,
  period: number,
  count: number,
  presentValue: number,
  futureValue = 0,
  type = 0,
): number {
  if (period < 1 || period > count) {
    fail('#NUM!');
  }
  if (type && period === 1) {
    return 0;
  }
  const payment = getPayment(rate, count, presentValue, futureValue, type);
  const interest =
    getFutureValue(rate, period - 1, payment, presentValue, type) * rate;

  return type ? interest / (1 + rate) : interest;
}

function getPayment(
  rate: number,
  count: number,
  presentValue: number,
  futureValue = 0,
  type = 0,
): number {
  if (rate === 0) {
    return -(presentValue + futureValue) / count;
  }
  const growth = (1 + rate) ** count;

  return -(
    ((presentValue * growth + futureValue) * rate) /
    ((type ? 1 + rate : 1) * (growth - 1))
  );
}

/** Value before the first payment, which is not reduced. */
function getPresentValue(rate: number, values: readonly number[]): number {
  return values.reduce(
    (sum, value, period) => sum + value / (1 + rate) ** period,
    0,
  );
}

/** Rate for which a function gives 0, found with its slope from several starts. */
function solve(calculate: (rate: number) => number, guess: number): number {
  for (const start of [guess, 0.1, 0.01, -0.1, 0.5, -0.5, 2]) {
    let rate = start;

    for (let iteration = 0; iteration < ITERATIONS_MAX; iteration++) {
      const value = calculate(rate);
      const step = Math.max(Math.abs(rate), 1e-3) * 1e-6;
      const slope =
        (calculate(rate + step) - calculate(rate - step)) / (2 * step);
      const nextRate = rate - value / slope;

      if (!Number.isFinite(nextRate) || nextRate <= -1) {
        break;
      }
      if (Math.abs(nextRate - rate) < PRECISION) {
        return nextRate;
      }
      rate = nextRate;
    }
  }
  return fail('#NUM!');
}
