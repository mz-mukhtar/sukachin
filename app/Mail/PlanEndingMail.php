<?php

namespace App\Mail;

use App\Support\EthiopianCalendar;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** Seven days before a shop's free month or plan ends. */
class PlanEndingMail extends Mailable
{
    public function __construct(public readonly string $person, public readonly string $shop, public readonly DateTimeInterface $ends, public readonly bool $free) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: ($this->free ? 'Your free month ends soon' : 'Your plan ends soon').' — '.config('app.name'));
    }

    public function content(): Content
    {
        $day = CarbonImmutable::instance($this->ends)->setTimezone('Africa/Addis_Ababa');

        return new Content(text: 'mail.plan-ending', with: [
            'english' => EthiopianCalendar::format($day, 'en').' ('.$day->format('d/m/Y').')',
            'amharic' => EthiopianCalendar::format($day, 'am'), 'oromo' => EthiopianCalendar::format($day, 'om'),
            'pay' => config('ethionext.pay_details'), 'help' => config('ethionext.help_phone'),
        ]);
    }
}
