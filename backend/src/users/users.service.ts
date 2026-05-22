import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import * as bcrypt from 'bcrypt';
import { UsersRepository } from './users.repository';
import { CreateUserDto } from './dto/create-user.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    @Inject('MAIL_SERVICE') private readonly mailClient: ClientProxy,
  ) {}

  private generateOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  async register(dto: CreateUserDto): Promise<{ message: string }> {
    const existing = await this.usersRepository.findByEmail(dto.email);
    if (existing) throw new ConflictException('Email already registered');

    const password = await bcrypt.hash(dto.password, 10);
    const otp = this.generateOtp();
    const otp_expires_at = new Date(Date.now() + 10 * 60 * 1000);

    await this.usersRepository.create({ ...dto, password, otp, otp_expires_at });

    this.mailClient.emit('mail.send_otp', {
      email: dto.email,
      name: dto.name,
      otp,
    });

    return { message: 'Registration successful. Check your email for the OTP.' };
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<{ message: string }> {
    const user = await this.usersRepository.findByEmailWithSensitiveFields(dto.email);
    if (!user) throw new NotFoundException('User not found');
    if (user.email_verified) throw new BadRequestException('Email already verified');
    if (user.otp !== dto.otp) throw new BadRequestException('Invalid OTP');
    if (new Date() > user.otp_expires_at) throw new BadRequestException('OTP has expired');

    await this.usersRepository.update(user.id, {
      email_verified: true,
      otp: undefined,
      otp_expires_at: undefined,
    });

    return { message: 'Email verified successfully' };
  }

  async resendOtp(email: string): Promise<{ message: string }> {
    const user = await this.usersRepository.findByEmail(email);
    if (!user) throw new NotFoundException('User not found');
    if (user.email_verified) throw new BadRequestException('Email already verified');

    const otp = this.generateOtp();
    const otp_expires_at = new Date(Date.now() + 10 * 60 * 1000);

    await this.usersRepository.update(user.id, { otp, otp_expires_at });

    this.mailClient.emit('mail.send_otp', { email: user.email, name: user.name, otp });

    return { message: 'OTP resent successfully' };
  }

  findAll(): Promise<User[]> {
    return this.usersRepository.findAll();
  }

  async findOne(id: number): Promise<User> {
    const user = await this.usersRepository.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async remove(id: number): Promise<{ message: string }> {
    await this.findOne(id);
    await this.usersRepository.softDelete(id);
    return { message: 'User deleted successfully' };
  }
}
