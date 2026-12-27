/** crypto.randomUUID hanya ada di localhost/https; ini juga jalan lewat alamat Wi-Fi. */
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
