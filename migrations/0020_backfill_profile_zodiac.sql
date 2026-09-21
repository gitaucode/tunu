PRAGMA foreign_keys = ON;

INSERT INTO profile_attributes (user_id, zodiac_sign, show_zodiac, updated_at)
SELECT user_id,
  CASE
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '0120' AND '0218' THEN 'aquarius'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '0219' AND '0320' THEN 'pisces'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '0321' AND '0419' THEN 'aries'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '0420' AND '0520' THEN 'taurus'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '0521' AND '0620' THEN 'gemini'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '0621' AND '0722' THEN 'cancer'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '0723' AND '0822' THEN 'leo'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '0823' AND '0922' THEN 'virgo'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '0923' AND '1022' THEN 'libra'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '1023' AND '1121' THEN 'scorpio'
    WHEN substr(date_of_birth, 6, 2) || substr(date_of_birth, 9, 2) BETWEEN '1122' AND '1221' THEN 'sagittarius'
    ELSE 'capricorn'
  END,
  1,
  unixepoch()
FROM profiles
WHERE 1 = 1
ON CONFLICT(user_id) DO UPDATE SET
  zodiac_sign = excluded.zodiac_sign,
  show_zodiac = COALESCE(profile_attributes.show_zodiac, excluded.show_zodiac),
  updated_at = excluded.updated_at;
