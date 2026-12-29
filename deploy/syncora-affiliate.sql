-- Syncora 邀请返利。仅在目标库手动执行，不随版本升级覆盖管理员设置。
-- psql -X -v ON_ERROR_STOP=1 -f deploy/syncora-affiliate.sql
-- 首次启用后平滑重载应用，刷新首页注入的公开设置。
DO $affiliate$
DECLARE
    enabled text;
    rate numeric;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM settings WHERE key = 'site_name' AND value = 'Syncora') THEN
        RAISE EXCEPTION 'Expected the Syncora settings database';
    END IF;

    SELECT value INTO STRICT enabled FROM settings WHERE key = 'affiliate_enabled' FOR UPDATE;
    SELECT value::numeric INTO STRICT rate FROM settings WHERE key = 'affiliate_rebate_rate' FOR UPDATE;
    IF enabled = 'true' AND rate = 10 THEN
        RETURN;
    END IF;
    IF enabled <> 'false' OR rate <> 20 THEN
        RAISE EXCEPTION 'Unexpected affiliate configuration, refusing to overwrite it';
    END IF;

    UPDATE settings
    SET value = CASE key WHEN 'affiliate_enabled' THEN 'true' ELSE '10.00000000' END,
        updated_at = NOW()
    WHERE key IN ('affiliate_enabled', 'affiliate_rebate_rate');
END;
$affiliate$;
