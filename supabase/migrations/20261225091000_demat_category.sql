-- Demat accounts become a fifth holding category. An account has no amount and
-- no due date, so it produces no due instances, and it gets no default row in
-- reminder_rules: there is never anything to remind about.
alter type public.holding_category add value 'demat';
