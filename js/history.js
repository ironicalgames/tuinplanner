// Ongedaan maken / opnieuw, op basis van momentopnames (JSON-tekst).
// Tuinen zijn klein, dus volledige kopieën zijn eenvoudig en betrouwbaar.

export class History {
  constructor(limit = 200) {
    this.limit = limit;
    this.past = [];
    this.future = [];
  }

  // Bewaar de toestand van VÓÓR een wijziging.
  record(snapshot) {
    if (this.past.length && this.past[this.past.length - 1] === snapshot) return;
    this.past.push(snapshot);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  canUndo() { return this.past.length > 0; }
  canRedo() { return this.future.length > 0; }

  undo(current) {
    if (!this.past.length) return null;
    this.future.push(current);
    return this.past.pop();
  }

  redo(current) {
    if (!this.future.length) return null;
    this.past.push(current);
    return this.future.pop();
  }
}
