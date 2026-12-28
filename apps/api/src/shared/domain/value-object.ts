export abstract class ValueObject<P extends Record<string, unknown>> {
  protected readonly props: Readonly<P>;

  protected constructor(props: P) {
    this.props = Object.freeze({ ...props });
  }

  equals(other: ValueObject<P>): boolean {
    if (other.constructor !== this.constructor) return false;
    const keys = Object.keys(this.props);
    return (
      keys.length === Object.keys(other.props).length &&
      keys.every((key) => Object.is(this.props[key], other.props[key]))
    );
  }
}
