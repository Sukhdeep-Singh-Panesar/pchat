let counter = 0;

export function nextTestIp(): string {
    counter += 1;

    return `198.18.${Math.floor(counter / 256)}.${counter % 256}`;
}