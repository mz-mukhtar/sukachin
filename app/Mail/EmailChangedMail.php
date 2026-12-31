<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** Tells the old address that the sign-in email was changed, in case the person who asked was not the owner. */
class EmailChangedMail extends Mailable
{
    public function __construct(public readonly string $person) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Your sign-in email was changed — '.config('app.name'));
    }

    public function content(): Content
    {
        return new Content(text: 'mail.email-changed', with: ['help' => config('ethionext.help_phone')]);
    }
}
