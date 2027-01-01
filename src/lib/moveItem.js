// Returns the list with one item shifted by `offset`, or the same list when it cannot move.
export const moveItem = (list, id, offset) => {
  const from = list.findIndex((item) => item.id === id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};
