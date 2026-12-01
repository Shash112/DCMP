-- Phase 3 M1 / S19 — Additive column privilege: dcmp_app UPDATE on organizations.logo_url
--
-- Aligns full-schema grants with ADR-029 / Phase 2.1.12 Correction C customer profile
-- UPDATE set (display_name, logo_url, timezone, locale, updated_at).
-- S09 historically omitted logo_url; this stage corrects that omission without rewriting S09.
--
-- Authority: doc/PHASE_3_M1_LOGO_PRIVILEGE_REMEDIATION_PLAN.md (PO-authorized source prep)
-- Scope: single column GRANT only. No table-level UPDATE. No SELECT/INSERT/DELETE changes.
-- No RLS policy changes. No other roles or tables.
-- Idempotent: repeating GRANT UPDATE (logo_url) is a no-op when already present.
\set ON_ERROR_STOP on

GRANT UPDATE (logo_url) ON public.organizations TO dcmp_app;

\echo NOTICE: S19_organizations_logo_url_update_grant OK
