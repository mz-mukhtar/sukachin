<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{{ config('app.name') }} verification code</title></head>
<body style="margin:0;background:#f7f8f6;color:#101a15;font:16px/1.55 'Instrument Sans','Noto Sans Ethiopic',Arial,Helvetica,sans-serif;padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dce3dc">
<tr><td style="background:#0b2b21;padding:20px 28px;color:#ffffff;font-size:18px;font-weight:bold"><span style="display:inline-block;width:12px;height:12px;background:#0b2b21;border:3px solid #f8c02e;border-radius:6px;vertical-align:-6px;margin-right:10px"></span>{{ config('app.name') }}</td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 6px">Use the verification code below to continue.</p>
<p lang="am" style="margin:0 0 6px;color:#5b6861">ለመቀጠል ከታች ያለውን የማረጋገጫ ኮድ ይጠቀሙ።</p>
<p lang="om" style="margin:0 0 6px;color:#5b6861">Itti fufuuf koodii mirkaneessaa armaan gadii fayyadamaa.</p>
<p style="margin:22px 0;padding:20px;background:#fff1c7;border-radius:12px;text-align:center;font-size:38px;line-height:1.1;font-weight:bold;letter-spacing:9px">{{ $plainCode }}</p>
<p style="margin:0 0 6px;font-size:14px">This code expires in {{ $expiresInMinutes }} minutes and can only be used once.</p>
<p lang="am" style="margin:0 0 6px;font-size:14px;color:#5b6861">ይህ ኮድ ከ{{ $expiresInMinutes }} ደቂቃ በኋላ ጊዜው ያልፋል፣ ለአንድ ጊዜ ብቻ ያገለግላል።</p>
<p lang="om" style="margin:0 0 6px;font-size:14px;color:#5b6861">Koodiin kun daqiiqaa {{ $expiresInMinutes }} booda yeroon isaa darba; yeroo tokko qofa tajaajila.</p>
<p style="margin:16px 0 0;font-size:13px;color:#5b6861">If you did not request this, you can safely ignore this message.</p>
</td></tr>
</table>
</body>
</html>
