-- 0005_generic_core.sql — biến boilerplate thành lõi SaaS đa dụng.
-- Bỏ CHECK khóa cứng danh mục ở tầng SQL; validate chuyển lên tầng app
-- (Zod/registry/plans) để SaaS clone ra tự định nghĩa provider, gói và
-- cổng thanh toán mà không cần sửa migration lõi.
-- Giữ nguyên các CHECK trạng thái nội bộ (status) và amount_vnd > 0.

alter table public.provider_accounts
  drop constraint if exists provider_accounts_provider_check;
alter table public.project_connections
  drop constraint if exists project_connections_provider_check;
alter table public.profiles
  drop constraint if exists profiles_plan_check;
alter table public.billing_orders
  drop constraint if exists billing_orders_gateway_check;
