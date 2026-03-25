import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard, type AnyAuthIdentity } from './auth.guard';
import { BrokerService } from './broker.service';
import { ConnectDto } from './dto/connect.dto';
import { ApproveRiskDto } from './dto/approve-risk.dto';
import { BrowserCaptureDto } from './dto/browser-capture.dto';
import { ClaimBrowserJobDto } from './dto/claim-browser-job.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateBrowserJobDto } from './dto/update-browser-job.dto';
import { ProxyRequestDto } from './dto/proxy-request.dto';
import { SubmitLoginDto } from './dto/submit-login.dto';

@Controller('api')
export class BrokerController {
  constructor(private readonly brokerService: BrokerService) {}

  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'anyauth-api',
      time: new Date().toISOString(),
    };
  }

  @Get('apps')
  @UseGuards(AuthGuard)
  getCatalog() {
    return this.brokerService.getCatalog();
  }

  // ── Session token flow (public — no auth guard on GET/POST for user-facing steps) ──

  @Post('sessions')
  @UseGuards(AuthGuard)
  createSession(@Req() request: CallerRequest, @Body() body: CreateSessionDto) {
    return this.brokerService.createSession(request.anyauthIdentity.id, body);
  }

  @Get('sessions/:token')
  getSession(@Param('token') token: string) {
    return this.brokerService.getSession(token);
  }

  @Get('sessions/:token/start')
  beginBrokerAuth(@Param('token') token: string, @Res() response: Response) {
    const redirectUrl = this.brokerService.beginBrokerAuth(token);
    return response.redirect(302, redirectUrl);
  }

  @Get('sessions/:token/callback')
  async finalizeBrokerCallback(
    @Param('token') token: string,
    @Query() query: Record<string, string | undefined>,
    @Res() response: Response,
  ) {
    const redirectUrl = await this.brokerService.finalizeBrokerCallback(
      token,
      query,
    );
    return response.redirect(302, redirectUrl);
  }

  @Post('sessions/:token/login')
  submitLogin(@Param('token') token: string, @Body() body: SubmitLoginDto) {
    return this.brokerService.submitLogin(token, body);
  }

  @Post('sessions/:token/browser-capture')
  captureBrowserSession(
    @Param('token') token: string,
    @Body() body: BrowserCaptureDto,
  ) {
    return this.brokerService.captureBrowserSession(token, body);
  }

  @Post('sessions/:token/browser-jobs')
  createBrowserJob(@Param('token') token: string) {
    return this.brokerService.createBrowserJob(token);
  }

  @Get('sessions/:token/browser-jobs/:jobId')
  getBrowserJob(@Param('token') token: string, @Param('jobId') jobId: string) {
    return this.brokerService.getBrowserJob(token, jobId);
  }

  @Post('sessions/:token/browser-jobs/:jobId/complete')
  completeBrowserJob(
    @Param('token') token: string,
    @Param('jobId') jobId: string,
    @Body() body: BrowserCaptureDto,
  ) {
    return this.brokerService.completeBrowserJob(token, jobId, body);
  }

  @Post('sessions/:token/consent')
  approveConsent(
    @Param('token') token: string,
    @Body() body: { email: string },
  ) {
    return this.brokerService.approveConsent(token, body.email);
  }

  // ── Connections ─────────────────────────────────────────────────────────

  @Get('connections')
  @UseGuards(AuthGuard)
  getConnections(@Req() request: CallerRequest) {
    return this.brokerService.getConnections(request.anyauthIdentity.id);
  }

  @Get('connections/:id')
  @UseGuards(AuthGuard)
  getConnection(@Req() request: CallerRequest, @Param('id') id: string) {
    return this.brokerService.getConnection(request.anyauthIdentity.id, id);
  }

  @Post('connections/connect')
  @UseGuards(AuthGuard)
  connect(@Req() request: CallerRequest, @Body() body: ConnectDto) {
    return this.brokerService.connectApp(request.anyauthIdentity.id, body);
  }

  @Post('connections/:id/revoke')
  @UseGuards(AuthGuard)
  revoke(@Req() request: CallerRequest, @Param('id') id: string) {
    return this.brokerService.revokeConnection(request.anyauthIdentity.id, id);
  }

  @Post('connections/:id/reauthorize')
  @UseGuards(AuthGuard)
  reauthorize(@Req() request: CallerRequest, @Param('id') id: string) {
    return this.brokerService.reauthorizeConnection(
      request.anyauthIdentity.id,
      id,
    );
  }

  @Post('connections/:id/approve-risk')
  @UseGuards(AuthGuard)
  approveRisk(
    @Req() request: CallerRequest,
    @Param('id') id: string,
    @Body() body: ApproveRiskDto,
  ) {
    return this.brokerService.approveRiskAction(
      request.anyauthIdentity.id,
      id,
      body,
    );
  }

  @Post('connections/:id/proxy')
  @UseGuards(AuthGuard)
  proxyConnection(
    @Req() request: CallerRequest,
    @Param('id') id: string,
    @Body() body: ProxyRequestDto,
  ) {
    return this.brokerService.proxyConnection(
      request.anyauthIdentity.id,
      id,
      body,
    );
  }

  @Post('worker/browser-jobs/claim')
  @UseGuards(AuthGuard)
  claimNextBrowserJob(
    @Req() request: CallerRequest,
    @Body() body: ClaimBrowserJobDto,
  ) {
    assertWorkerIdentity(request.anyauthIdentity);
    return this.brokerService.claimNextBrowserJob(
      request.anyauthIdentity.id,
      request.anyauthIdentity.workerPools,
      body.workerId,
      body.note,
    );
  }

  @Post('worker/browser-jobs/:jobId')
  @UseGuards(AuthGuard)
  updateBrowserJob(
    @Req() request: CallerRequest,
    @Param('jobId') jobId: string,
    @Body() body: UpdateBrowserJobDto,
  ) {
    assertWorkerIdentity(request.anyauthIdentity);
    return this.brokerService.updateBrowserJob(
      jobId,
      request.anyauthIdentity.id,
      request.anyauthIdentity.workerPools,
      body.workerId,
      body,
    );
  }

  @Get('audit')
  @UseGuards(AuthGuard)
  getAuditLog(@Req() request: CallerRequest) {
    return this.brokerService.getAuditLog(request.anyauthIdentity.id);
  }
}

type CallerRequest = {
  anyauthIdentity: AnyAuthIdentity;
};

function assertWorkerIdentity(identity: AnyAuthIdentity) {
  if (identity.kind !== 'worker') {
    throw new ForbiddenException('Worker token required');
  }
}
