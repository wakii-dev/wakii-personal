---
paths:
  - 'team-ops/**'
  - 'workflow-gates'
---

# Workflow Gates — brainstorm + impact bắt buộc (team-ops)

> Nguồn: CEO room wakii-hq 29/11 (tin b8667769): "brainstorm và đánh giá impact là bắt buộc cho mọi workflow".

1. **2 gate trước khi dispatch dev, không ngoại lệ theo kích thước:** (a) brainstorm — làm rõ ý định, điều kiện đạt, biện pháp; (b) impact analysis — touch map, hiệu ứng thứ cấp, rủi ro, so sánh ≥2 phương án rồi mới chọn.
2. **Fix nhỏ vẫn chạy gate rút gọn:** ≤3 file và không đụng logic nghiệp vụ lớn → captain tự chạy impact check nhanh (grep caller + liệt kê rõ thứ có thể phá) và ghi 1 dòng lý do trong tin dispatch; KHÔNG bỏ gate.
3. **Impact do role riêng làm khi việc lớn:** impact-analyst thực hiện, kết quả đăng room/gắn item TRƯỚC khi code bắt đầu.
4. **Miễn trừ duy nhất:** CEO nói "gấp, bỏ qua gate" cho việc cụ thể — phải ghi nguồn tin vào ticket/item.
5. **Điểm dừng:** impact có mục rủi ro CAO → chặn dispatch hoặc chặn merge, xử lý xong mới chạy tiếp.

Ví dụ:

- WRONG: nhận việc "thêm nút vào room UI" → viết brief cho weaver ngay.
- CORRECT: nhận cùng việc → brainstorm ý định (nút cho ai, điều kiện gì) → impact-analyst kiểm (file renderer nào, polling có tốn CPU, dark/light) → có verdict mới dispatch.
