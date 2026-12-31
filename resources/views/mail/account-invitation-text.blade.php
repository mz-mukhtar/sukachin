{!! config('app.name') !!}
You have been invited to a shop account. Use this single-use link to choose your password within {{ $ttlMinutes >= 2880 ? round($ttlMinutes / 1440).' days' : $ttlMinutes.' minutes' }}. The shop must be active before you can use it.
ወደ ሱቅ መለያ ተጋብዘዋል። {{ $ttlMinutes >= 2880 ? 'በ'.round($ttlMinutes / 1440).' ቀናት ውስጥ' : 'በ'.$ttlMinutes.' ደቂቃ ውስጥ' }} የይለፍ ቃልዎን ለመምረጥ ይህን ማገናኛ ይጠቀሙ። ከመጠቀምዎ በፊት ሱቁ መንቃት አለበት።
Gara herrega suuqii affeeramtaniittu. {{ $ttlMinutes >= 2880 ? 'Guyyaa '.round($ttlMinutes / 1440).' keessatti' : 'Daqiiqaa '.$ttlMinutes.' keessatti' }} jecha icciitii filachuuf geessituu kana fayyadamaa. Itti fayyadamuun dura suuqiin hojiitti galuu qaba.
Accept invitation / ግብዣውን ተቀበል / Affeerraa fudhadhu
{!! $resetUrl !!}
