// decode.ts — safe URI-component decode cho path params. Doltech url keys có
// thể chứa ký tự ngoài ASCII (blog slug tiếng Việt); client encodeURIComponent
// khi gọi. Fastify/find-my-way đã decode params một lần — decode lần 2 là
// no-op với slug bình thường nhưng NÉM URIError nếu slug chứa '%' literal
// (không phải escape hợp lệ) → fallback trả nguyên chuỗi thay vì 500.
export function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
