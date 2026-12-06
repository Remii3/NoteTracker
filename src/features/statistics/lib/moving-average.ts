export function calculateMovingAverage(values: number[], windowSize: number) {
  const size = Math.max(1, Math.floor(windowSize));
  let sum = 0;

  return values.map((value, index) => {
    sum += value;
    if (index >= size) sum -= values[index - size];

    return sum / Math.min(index + 1, size);
  });
}

export function calculateChartMovingAverage(
  points: Array<{ value: number; partial?: boolean }>,
  windowSize: number,
) {
  const averages = calculateMovingAverage(
    points.filter((point) => !point.partial).map((point) => point.value),
    windowSize,
  );
  let completeIndex = 0;
  return points.map((point) =>
    point.partial ? null : Number(averages[completeIndex++].toFixed(1)),
  );
}
