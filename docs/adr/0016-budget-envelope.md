# ADR-0016 — Monthly budget envelope (Slice 0)

**Status: PENDING-FINANCE (không thể auto-default — cần số thật từ owner)**
**Context:** Bandwidth CDN tự host + LLM/speech API + VM = 3 dòng chi phí chính.
**Placeholder defaults để không chặn:** VM 3-node ≈ 3–6tr VND/tháng; LLM/Azure: cap 200 USD/tháng cho S1 (fake provider là default, chỉ bật thật khi cần demo); bandwidth: theo用量 POP, alert tại 80% dự toán.
**Consequences:** Các con số trên là HÀNG RÀO an toàn tạm, không phải ngân sách. Owner điền số thật → cập nhật alert §37.
