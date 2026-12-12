-- The original rollout also replaced live editorial and catalogue data.
-- Only initialize a new, empty catalogue. Keep the journal position stable.
DO $playroom$
BEGIN
  IF EXISTS (SELECT 1 FROM public.products) THEN
    RETURN;
  END IF;

  -- Serialize first-time initialization with other writers, then check again.
  LOCK TABLE public.products IN SHARE ROW EXCLUSIVE MODE;
  IF NOT EXISTS (SELECT 1 FROM public.products) THEN
    INSERT INTO public.products ("sku", "name_en", "name_th", "type", "price_thb", "grants", "active") VALUES
      ('PLAYROOM_ENTRY_1H', 'Kids Playroom — 1-Hour Entry', 'Kids Playroom — เข้าเล่น 1 ชั่วโมง', 'TIMED_ENTRY', 149, '{"hours":1}'::jsonb, true),
      ('PLAYROOM_ENTRY_2H', 'Kids Playroom — 2-Hour Entry', 'Kids Playroom — เข้าเล่น 2 ชั่วโมง', 'TIMED_ENTRY', 249, '{"hours":2}'::jsonb, true),
      ('PLAYROOM_EXTRA_1H', 'Kids Playroom — Additional Hour', 'Kids Playroom — เพิ่มเวลา 1 ชั่วโมง', 'ADDON', 80, '{"hours":1,"extendOnly":true}'::jsonb, true),
      ('PLAYROOM_EXTRA_ADULT_1H', 'Kids Playroom — Additional Adult (per hour)', 'Kids Playroom — ผู้ใหญ่เพิ่มเติม (ต่อชั่วโมง)', 'ADDON', 50, '{"receiptOnly":true}'::jsonb, true),
      ('PLAYROOM_CRAYON_ACTIVITY', 'Kids Playroom — Crayon Activity', 'Kids Playroom — กิจกรรมสีเทียน', 'ADDON', 45, '{"receiptOnly":true}'::jsonb, true),
      ('PLAYROOM_CLAY_SMALL', 'Kids Playroom — Small Soft-Clay Figure', 'Kids Playroom — ฟิกเกอร์ดินปั้นนิ่มขนาดเล็ก', 'ADDON', 69, '{"receiptOnly":true}'::jsonb, true),
      ('PLAYROOM_CLAY_LARGE', 'Kids Playroom — Large Soft-Clay Figure', 'Kids Playroom — ฟิกเกอร์ดินปั้นนิ่มขนาดใหญ่', 'ADDON', 99, '{"receiptOnly":true}'::jsonb, true),
      ('AFTERSCHOOL_ENTRY_1H', 'After School Explorer — 1 Hour', 'After School Explorer — 1 ชั่วโมง', 'TIMED_ENTRY', 199, '{"hours":1}'::jsonb, true),
      ('AFTERSCHOOL_ENTRY_2H', 'After School Explorer — 2 Hours', 'After School Explorer — 2 ชั่วโมง', 'TIMED_ENTRY', 300, '{"hours":2}'::jsonb, true),
      ('AFTERSCHOOL_HALF_DAY_4H', 'After School Explorer — 4-Hour Weekday Option', 'After School Explorer — ตัวเลือกวันธรรมดา 4 ชั่วโมง', 'TIMED_ENTRY', 599, '{"hours":4}'::jsonb, true),
      ('MEAL_AFTERSCHOOL', 'After School Meal Care Add-On', 'Meal Care หลังเลิกเรียน', 'ADDON', 299, '{"receiptOnly":true}'::jsonb, true)
    ON CONFLICT ("sku") DO NOTHING;
  END IF;
END;
$playroom$;
