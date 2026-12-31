<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{{ config('app.name') }}</title></head>
<body style="margin:0;background:#f7f8f6;color:#101a15;font:16px/1.55 'Instrument Sans','Noto Sans Ethiopic',Arial,Helvetica,sans-serif;padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dce3dc">
<tr><td style="background:#0b2b21;padding:20px 28px;color:#ffffff;font-size:18px;font-weight:bold"><span style="display:inline-block;width:12px;height:12px;background:#0b2b21;border:3px solid #f8c02e;border-radius:6px;vertical-align:-6px;margin-right:10px"></span>{{ config('app.name') }}</td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 16px">Use this single-use link to reset your password. It expires in {{ $ttlMinutes }} minutes. If you did not request it, ignore this email.</p>
<p lang="am" style="margin:0 0 16px;color:#5b6861">የይለፍ ቃልዎን ለመቀየር ይህን ለአንድ ጊዜ የሚያገለግል ማገናኛ ይጠቀሙ። ከ{{ $ttlMinutes }} ደቂቃ በኋላ ጊዜው ያልፋል። ካልጠየቁት ይህን መልዕክት ይተዉት።</p>
<p lang="om" style="margin:0 0 16px;color:#5b6861">Jecha icciitii keessan jijjiiruuf geessituu yeroo tokko qofa tajaajilu kana fayyadamaa. Daqiiqaa {{ $ttlMinutes }} booda yeroon isaa darba. Yoo hin gaafatin, ergaa kana dhiisaa.</p>
<a href="{{ $resetUrl }}" rel="noreferrer" style="display:block;margin-top:24px;background:#10402f;color:#ffffff;text-align:center;text-decoration:none;font-weight:bold;padding:16px 20px;border-radius:10px">Reset password / የይለፍ ቃል ቀይር / Jecha icciitii jijjiiri</a>
</td></tr>
</table>
</body>
</html>
