import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { MailService } from './mail.service';

interface SendOtpPayload {
  email: string;
  name: string;
  otp: string;
}

@Controller()
export class MailController {
  private readonly logger = new Logger(MailController.name);

  constructor(private readonly mailService: MailService) {}

  @EventPattern('mail.send_otp')
  async handleSendOtp(@Payload() data: SendOtpPayload) {
    await this.mailService.sendOtpEmail(data.email, data.name, data.otp);
    this.logger.log(`Processed OTP event for ${data.email}`);
  }
}
