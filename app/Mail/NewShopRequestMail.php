<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** Tells the site admin that someone asked for a shop. */
class NewShopRequestMail extends Mailable
{
    public function __construct(public readonly string $shop, public readonly string $person, public readonly string $phone, public readonly string $place, public readonly string $url) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'New shop request: '.$this->shop);
    }

    public function content(): Content
    {
        return new Content(text: 'mail.new-shop-request');
    }
}
