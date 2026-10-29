# ADR-0017 — Legacy BE source access (Slice 0)

**Status: PENDING-OWNER (không thể auto-default — cần vị trí repo BE + quyền đọc)**
**Context:** Port scoring engine (S3) và data migration (replicate phase) cần source BE cũ sau apigateway.dol.vn. Không có → reverse-engineer từ hành vi (đắt hơn nhiều).
**Việc cần:** owner cung cấp URL repo + quyền đọc cho: (1) service chấm điểm IELTS/TOEIC, (2) Directus instance dump, (3) kafka-rest consumer list, (4) audio-service repo.
**Fallback nếu không có:** characterization từ hành vi (golden-master) vẫn đủ để S3a đi tiếp nhưng chậm hơn ~30% ước tính — đã phản ánh trong §11 contingency.
