export function joinPlace(value: string): string | undefined {
	const text = value.trim();
	if (!text) return;
	const id = /^\d+$/.test(text)
		? text
		: /^https:\/\/(?:(?:www|web|m)\.)?roblox\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?games\/(\d+)(?:[/?#]|$)/i.exec(
				text,
			)?.[1];
	if (
		!id ||
		id.length > 19 ||
		BigInt(id) < 1n ||
		BigInt(id) > 9223372036854775807n
	)
		throw Error("Enter a positive place ID or a Roblox game URL.");
	return id;
}
