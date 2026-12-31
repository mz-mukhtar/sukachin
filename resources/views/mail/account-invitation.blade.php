<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{{ config('app.name') }}</title></head>
<body style="margin:0;background:#f7f8f6;color:#101a15;font:16px/1.55 'Instrument Sans','Noto Sans Ethiopic',Arial,Helvetica,sans-serif;padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dce3dc">
<tr><td style="background:#0b2b21;padding:20px 28px;color:#ffffff;font-size:18px;font-weight:bold"><span style="display:inline-block;width:12px;height:12px;background:#0b2b21;border:3px solid #f8c02e;border-radius:6px;vertical-align:-6px;margin-right:10px"></span>{{ config('app.name') }}</td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 16px">You have been invited to a shop account. Use this single-use link to choose your password within {{ $ttlMinutes >= 2880 ? round($ttlMinutes / 1440).' days' : $ttlMinutes.' minutes' }}. The shop must be active before you can use it.</p>
<p lang="am" style="margin:0 0 16px;color:#5b6861">ወደ ሱቅ መለያ ተጋብዘዋል። {{ $ttlMinutes >= 2880 ? 'በ'.round($ttlMinutes / 1440).' ቀናት ውስጥ' : 'በ'.$ttlMinutes.' ደቂቃ ውስጥ' }} የይለፍ ቃልዎን ለመምረጥ ይህን ማገናኛ ይጠቀሙ። ከመጠቀምዎ በፊት ሱቁ መንቃት አለበት።</p>
<p lang="om" style="margin:0 0 16px;color:#5b6861">Gara herrega suuqii affeeramtaniittu. {{ $ttlMinutes >= 2880 ? 'Guyyaa '.round($ttlMinutes / 1440).' keessatti' : 'Daqiiqaa '.$ttlMinutes.' keessatti' }} jecha icciitii filachuuf geessituu kana fayyadamaa. Itti fayyadamuun dura suuqiin hojiitti galuu qaba.</p>
<a href="{{ $resetUrl }}" rel="noreferrer" style="display:block;margin-top:24px;background:#10402f;color:#ffffff;text-align:center;text-decoration:none;font-weight:bold;padding:16px 20px;border-radius:10px">Accept invitation / ግብዣውን ተቀበል / Affeerraa fudhadhu</a>
</td></tr>
</table>
</body>
</html>
